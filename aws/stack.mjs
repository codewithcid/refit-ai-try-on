// CloudFormation builds the inline Lambda ZIP. The gateway accepts POST
// requests only. Vercel proxies them and the browser never sees the service key.
const ref = Ref => ({Ref})
const attr = (name,key='Arn') => ({'Fn::GetAtt':[name,key]})
const sub = value => ({'Fn::Sub':value})
const resource = (type,Properties) => ({Type:'AWS::'+type,Properties})

export function template(code) {
  if (!code?.trim()) throw Error('Lambda bundle required')
  const resources = {
    Passes:resource('DynamoDB::Table',{
      BillingMode:'PAY_PER_REQUEST',
      AttributeDefinitions:[{AttributeName:'id',AttributeType:'S'}],
      KeySchema:[{AttributeName:'id',KeyType:'HASH'}],
      TimeToLiveSpecification:{AttributeName:'ttl',Enabled:true}
    }),
    Logs:resource('Logs::LogGroup',{
      LogGroupName:sub('/aws/lambda/${AWS::StackName}-passport'),RetentionInDays:3
    }),
    ExecutionRole:resource('IAM::Role',{
      AssumeRolePolicyDocument:{Version:'2012-10-17',Statement:[{
        Effect:'Allow',Principal:{Service:'lambda.amazonaws.com'},Action:'sts:AssumeRole'
      }]},
      Policies:[{PolicyName:'PassportOnly',PolicyDocument:{Version:'2012-10-17',Statement:[
        {Effect:'Allow',Action:['dynamodb:GetItem','dynamodb:PutItem','dynamodb:DeleteItem'],Resource:attr('Passes')},
        {Effect:'Allow',Action:['logs:CreateLogStream','logs:PutLogEvents'],Resource:attr('Logs')}
      ]}}]
    }),
    Passport:resource('Lambda::Function',{
      FunctionName:sub('${AWS::StackName}-passport'),
      Runtime:'nodejs22.x',Handler:'index.handler',Timeout:6,MemorySize:256,
      Code:{ZipFile:code},Role:attr('ExecutionRole'),
      Environment:{Variables:{TABLE_NAME:ref('Passes'),PROXY_DIGEST:ref('ProxyDigest')}}
    }),
    Gateway:resource('ApiGatewayV2::Api',{Name:ref('AWS::StackName'),ProtocolType:'HTTP'}),
    Integration:resource('ApiGatewayV2::Integration',{
      ApiId:ref('Gateway'),IntegrationType:'AWS_PROXY',IntegrationUri:attr('Passport'),
      PayloadFormatVersion:'2.0',TimeoutInMillis:6200
    }),
    Invoke:resource('Lambda::Permission',{
      FunctionName:ref('Passport'),Action:'lambda:InvokeFunction',Principal:'apigateway.amazonaws.com',
      SourceArn:sub('arn:${AWS::Partition}:execute-api:${AWS::Region}:${AWS::AccountId}:${Gateway}/*/POST/*')
    }),
    Stage:resource('ApiGatewayV2::Stage',{
      ApiId:ref('Gateway'),StageName:'$default',AutoDeploy:true,
      DefaultRouteSettings:{ThrottlingBurstLimit:8,ThrottlingRateLimit:3}
    })
  }
  for (const path of ['passes','redeem','revoke','metrics']) {
    resources['Route'+path] = resource('ApiGatewayV2::Route',{
      ApiId:ref('Gateway'),RouteKey:'POST /'+path,Target:sub('integrations/${Integration}')
    })
  }
  return {
    AWSTemplateFormatVersion:'2010-09-09',
    Description:'RE:FIT optional revocable shopping preferences and consented counters',
    Parameters:{ProxyDigest:{Type:'String',AllowedPattern:'[a-f0-9]{64}',Description:'SHA-256 of a random Vercel service key'}},
    Resources:resources,
    Outputs:{Origin:{Value:attr('Gateway','ApiEndpoint')},FunctionName:{Value:ref('Passport')}}
  }
}
