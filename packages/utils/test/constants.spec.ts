import { expect, test } from 'bun:test';
import { MEDIA_UPLOAD_CONSTANTS, SYNC_CONSTANTS } from '../src/constants';

test('media upload retries match sync retries', () => {
  expect(MEDIA_UPLOAD_CONSTANTS.MAX_RETRIES).toBe(SYNC_CONSTANTS.MAX_RETRIES);
  expect(MEDIA_UPLOAD_CONSTANTS.CONCURRENCY_LIMIT).toBe(2);
});
