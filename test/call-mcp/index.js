const needle = require('needle');
const fs = require('fs');

// CMD line Parameters
const args = require('minimist')(process.argv.slice(2));

const BASE_URL = args['url'] ?? 'http://localhost:8080/mcp/';
const PAYLOAD_JSON = args['payload'];
const TOKEN = args['token'];

if (!TOKEN || !PAYLOAD_JSON) {
  console.error("--token and --payload arguments are required!")
  process.exit(1);
}

const url = BASE_URL + TOKEN;
console.log(`>>>Sending POST request to: ${url}`);

needle('post', url, JSON.parse(fs.readFileSync(PAYLOAD_JSON, {encoding: 'utf-8'})), {json:true})
  .then(res => {
    if (res.statusCode === 200) {
      console.log("<<<Received response:");
      if (typeof(res.body.error) === 'object') {
        // A protocol error
        console.error(`Procotol Error (${res.body.error.code}): ${res.body.error.message}`);
      } else if (res.body.result.content?.length === 1 && res.body.result.content[0].type === "text") {
        // Print out the text content, don't JSON format it
        if (res.body.result.isError) {
          // print as error text
          console.error(`Error: ${res.body.result.content[0].text}`);
        } else {
          // print as regular text
          console.log(res.body.result.content[0].text);
        }
      } else if (typeof(res.body.result) === 'object') {
        console.log(JSON.stringify(res.body.result, null, 2));
      } else {
        console.dir(res.body);
      }
    } else {
      console.error(`Server responded with HTTP ${res.statusCode}: ${res.body}`);
    }
  })
  .catch(err => console.error(err));
