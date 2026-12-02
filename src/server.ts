import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import type { ExtendedWebSocket } from './types/websocket.types.js';
import { ClassiXModule } from './classix/classix.module.js';
import minimist from 'minimist';
import bodyParser from 'body-parser';

/** CMD options:
 * 
 * --port <port number>
 * --host <host name>            just for debug output at the moment
 * --trust-proxy <true/false>    set to 'true' to use ip from x-forward-for header (default = false)
 * --klio-url <url>              overwrite the default KLIO url prefix - this is being sent to classix and returned by OpenMcpConnection
 * --custom-id <true|false>      set to 'true' to allow classix to choose the endpoint id by connecting to /classix/<id>.
 *                               The MCP endpoint will then be /mcp/<id>.
 *                               This disables the automatic generation of unique ids for identifying the classix instance.
 *                               This results in potentially guessable endpoint ids, but may be useful when stable endpoints are needed (eg. vscode mcp servers)
 *                               (default = false)
 * 
 * ENVIRONMENT variables:
 *  KLIO_URL - overwrite the default KLIO url prefix
 *  HOST - set the host via environment variable
 *  POST - set the port via environment variable
 *  TRUST_PROXY - set to 'true' to enable
 *  CUSTOM_ID - set to 'true'  to enable
 */
const args = minimist(process.argv.slice(2)); // parse command line arguments

const port = parseInt(args['port'] ?? process.env['PORT'] ?? '9999');
const host = args['host'] ?? process.env['HOST'] ?? 'localhost';
const trustProxy = String(args['trust-proxy'] ?? process.env['TRUST_PROXY'] ?? 'false').toLowerCase() === 'true';
const klioUrl = args['klio-url'] ?? process.env['KLIO_URL'] ?? 'https://classix.ai/Klio/chat?agent=';
const customId = String(args['custom-id'] ?? process.env['CUSTOM_ID'] ?? 'false').toLowerCase() === 'true';

const classixModule = new ClassiXModule(klioUrl, customId);

const app = express();

//FIXME DO 17.04.2026: for now only http protocol
const server = createServer(app);

const wss = new WebSocketServer({ 
  server, 
  verifyClient: classixModule.verifyWebsocketClient
});


// Now patch the handleUpgrade method to retrieve the socket's IP and path
(wss as any).oldUpgradeHandler = wss.handleUpgrade;
wss.handleUpgrade = function(request, socket, upgradeHead, callback) {
  (this as any).oldUpgradeHandler(request, socket, upgradeHead, function(websocket: ExtendedWebSocket) {
    websocket.ip = (socket as any).remoteAddress;
    websocket.path = request.url!;

    // If MorphIT knows it is behind our own reverse proxy, then we can trust it's x-forwared-for header to retrieve the client's actual ip address.
    if (trustProxy && request.headers['x-forwarded-for']) {
      // The x-forwarded-for header is a ', '-separated list where the left most entry denotes the client's original ip
      if (typeof(request.headers['x-forwarded-for']) === 'string') {
        websocket.ip = request.headers['x-forwarded-for'].split(", ")[0]!;
      } else {
        websocket.ip = request.headers['x-forwarded-for'][0]!;
      }
    }

    callback(websocket, request);
  });
};

// Handle incoming connections
wss.on('connection', (websocket : ExtendedWebSocket, _request) => { classixModule.connected(websocket); });

// Parse json request bodies
app.use(bodyParser.json());

// Handle synchronous MCP requests via POST
app.post('/mcp/:id', async (req, res) => {
  const response = await classixModule.handleMcpPostRequest(req.params['id'], req.body);
  
  if ('http_status' in response) {
    // Error response
    res.status(response.http_status);
    if (response.text) {
      res.send(response.text);
    }
    res.end();
  } else {
    // Regular jsonrpc response
    res.json(response);
  }
});

// Handle event notification streams via GET
app.get('/mcp/:id', (req, res) => {
  // The client must set the correct accept header
  if (!req.accepts('text/event-stream')) {
    res.sendStatus(406);
    return;
  }

  try {
    const observable = classixModule.handleMcpNotifications(req.params['id']);
    // Establish SSE stream connection
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    
    
    const subscription = observable.subscribe({
      // Forward any notification that classix sends over the event stream
      next: notification => { res.write(`data: ${JSON.stringify(notification)}\n\n`); }, 

      // Close the SSE connection if classix disconnected
      complete: () => { res.end(); } 
    });

    // Stop listening to classix events if the client closes this connection
    res.on('close', () => subscription.unsubscribe());

  } catch (err: any) {
    res.status(404);
    res.send(err.message);
  }
});





console.log(`ClassiX-Endpoint at:      ws://${host}:${port}/classix`);
console.log(`API endpoint at:        http://${host}:${port}/mcp`);
console.log('\n');
server.listen(port);

