import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import type { ExtendedWebSocket } from './types/websocket.types.js';
import { classixModule } from './classix/classix.module.js';
import minimist from 'minimist';
import bodyParser from 'body-parser';

let port = 8080;
let host = 'localhost';
let trustProxy = false;
let klioUrl = 'https://classix.ai/Klio/chat?agent=';

/** CMD options:
 * 
 * --port <port number>
 * --host <host name> (just for debug output at the moment)
 * --trust-proxy (use ip from x-forward-for header)
 * 
 * ENVIRONMENT variables:
 *  KLIO_URL - overwrite the default KLIO url prefix
 *  HOST - set the host via environment variable
 *  POST - set the port via environment variable
 *  TRUST_PROXY - set to any value to enable
 */
const args = minimist(process.argv.slice(2)); // parse command line arguments

if (args['port']) {
  port = parseInt(args['port']);
} else if (process.env['PORT']) {
  port = parseInt(process.env['PORT'])
}


if (args['host']) {
  host = args['host'];
} else if (process.env["HOST"]) {
  host = process.env["HOST"];
}

if (args['trust-proxy'] || process.env["TRUST_PROXY"]) {
  trustProxy = true;
}

if (process.env['KLIO_URL']) {
  klioUrl = process.env['KLIO_URL'];
}


const app = express();

//FIXME DO 17.04.2026: for now only http protocol
const server = createServer(app);

const wss = new WebSocketServer({ 
  server, 
  verifyClient: (info, cb) => {
    if (info.req.url !== "/classix") {
      return cb(false, 404, 'Unknown websocket endpoint');
    }

    return cb(true); // accept ws connection
  }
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

// Set the api endpoint to be able to respond with the correct URL to classix
classixModule.klioUrl = klioUrl;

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

