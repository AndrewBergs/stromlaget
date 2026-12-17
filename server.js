import http from 'node:http';
import { ORIGIN, PORT, handler } from './lib/app.js';
import { startRecorder, warmUp } from './lib/history.js';

http.createServer(handler).listen(PORT, () => {
  console.log(ORIGIN);
  warmUp();
  if (process.env.RECORD !== '0') startRecorder();
});
