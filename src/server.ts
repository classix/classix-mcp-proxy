import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import type { ExtendedWebSocket } from './types/websocket.types.js';
import { classixModule } from './classix/classix.module.js';
import minimist from 'minimist';

let port = 8080;
let host = 'localhost';
let trustProxy = false;


/** CMD options:
 * 
 * --port <port number>
 * --host <host name>
 * --trust-proxy
 */
const args = minimist(process.argv.slice(2)); // parse command line arguments

if (args['port']) {
  port = parseInt(args['port']);
}
if (args['host']) {
  host = args['host'];
}
if (args['trust-proxy']) {
  trustProxy = true;
}


const app = express();

//DONTSUBMIT for now only http protocol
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
classixModule.apiEndpoint = `http://${host}:${port}/api`;

// Handle incoming connections
wss.on('connection', (websocket : ExtendedWebSocket, _request) => { classixModule.connected(websocket); });




console.log(`ClassiX-Endpoint at:      ws://${host}:${port}/classix`);
console.log(`API endpoint at:        http://${host}:${port}/api`);
console.log('\n');
server.listen(port);

