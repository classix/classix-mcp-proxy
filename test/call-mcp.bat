@REM Once the MCP server is running, classix is connected and the token is correctly set
@REM simply drop the json for the corresponding MCP call json onto this .bat file to run the request (or pass it as first argument)

SET TOKEN=local

SET TOOL_JSON=%~1
IF "%TOOL_JSON%" == "" (
  SET TOOL_JSON=tools_list.json
)

node call-mcp --token "%TOKEN%" --payload "%TOOL_JSON%"
PAUSE