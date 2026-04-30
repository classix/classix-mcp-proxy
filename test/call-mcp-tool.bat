@REM Once the MCP server is running, classix is connected and the token is correctly set
@REM simply drop the json for the corresponding tool call onto this .bat file to run the request (or pass it as first argument)

SET TOKEN=1d9408a5e6e7f59a9ece6ec072644d53fe27016d28dea87993068af55cfc288a

SET TOOL_JSON=%~1
IF "%TOOL_JSON%" == "" (
  SET TOOL_JSON=query_tools.json
)

node call-mcp-tool --token "%TOKEN%" --payload "%TOOL_JSON%"
PAUSE