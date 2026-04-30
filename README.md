# classix-mcp-proxy

This nodejs server accepts incoming websocket connections and creates unique POST API endpoints for each one of them


## Build

Requires: Node 20 or newer

    npm ci
    npm build


## Local testing

### 1. Start MCP proxy

    npm run start

And let the process run

### 2. Launch classix
To make classix connect to the local MCP proxy, launch it as follows:

    SET CX_MCP_PROXY_ENDPOINT=ws://localhost:8080/classix
    cxas <bindir/dlloption>

and login

### 3. Prepare test script
Run `npm install` in the `test/call-mcp-tool` directory.
Copy the agent token form the KLIO URL (from the opened browser window) into the script `test\call-mcp-tool.bat`.

### 4. Test tool calls
Now you can simply drop the JSON files for the corresponding tool calls from the `test` directory onto the `call-mcp-tool.bat` file to execute the tool call against the local classix instance and see its response.