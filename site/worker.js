// Validates one file away from the page, which stays responsive. It makes no request:
// the security policy of the page does not apply here.

import { checks, schemas } from 'virtual:schemas';
import { createValidator } from '../src/validate.js';

const validate = createValidator({ checks, schemas });

self.addEventListener('message', async ({ data }) => {
  try {
    self.postMessage({ report: await validate(new Uint8Array(await data.arrayBuffer())) });
  } catch {
    self.postMessage({ failed: true });
  }
});
