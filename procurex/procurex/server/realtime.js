const { Server } = require('socket.io');

let io = null;

function init(httpServer, origins) {
  io = new Server(httpServer, { cors: { origin: origins } });
  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);
  });
  return io;
}

// Routes call this; if sockets are not initialised it does nothing
function emit(event, payload) {
  if (io) io.emit(event, payload);
}

module.exports = { init, emit };