// Node.js Lambda runtimes supply the AWS SDK v3. No credentials are bundled.
import {DynamoDBClient} from '@aws-sdk/client-dynamodb'
import {DynamoDBDocumentClient, PutCommand, GetCommand, DeleteCommand} from '@aws-sdk/lib-dynamodb'
import {createRuntime} from './runtime.mjs'

const client = DynamoDBDocumentClient.from(new DynamoDBClient({maxAttempts:2}))
const TableName = process.env.TABLE_NAME
export const handler = createRuntime({
  digest:process.env.PROXY_DIGEST,
  db:{
    put:Item => client.send(new PutCommand({TableName,Item,ConditionExpression:'attribute_not_exists(id)'})),
    get:async id => (await client.send(new GetCommand({TableName,Key:{id},ConsistentRead:true}))).Item,
    remove:id => client.send(new DeleteCommand({TableName,Key:{id}}))
  }
})
