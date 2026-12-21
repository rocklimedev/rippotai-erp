import test from 'node:test';
import assert from 'node:assert/strict';
import { youtubeEmbedUrl } from './video-links.js';

test('report links resolve to the official player without arbitrary parameters', () => {
  for (const path of ['www.youtube.com/watch?v=abc123_-XYZ&list=foo', 'youtu.be/abc123_-XYZ?t=5', 'm.youtube.com/shorts/abc123_-XYZ', 'www.youtube-nocookie.com/embed/abc123_-XYZ']) {
    assert.equal(youtubeEmbedUrl('https://' + path), 'https://www.youtube.com/embed/abc123_-XYZ');
  }
});

test('other links and malformed IDs never create players', () => {
  for (const url of ['https://youtube.com.example.org/watch?v=abc123_-XYZ', 'https://youtube.com/watch?v=bad', 'https://youtu.be/abc123_-XYZ/other', 'javascript:alert(1)', 'https://example.com/file.mp4']) {
    assert.equal(youtubeEmbedUrl(url), null);
  }
});
