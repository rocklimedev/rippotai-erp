-- Role grants are managed by administrators in Build > YouTube video uploads.
INSERT INTO permissions (id, name, resource, action, description, created_at)
SELECT UUID(), 'youtube:upload', 'youtube', 'upload', 'Upload private site report videos to the configured YouTube channel', NOW()
WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE resource = 'youtube' AND action = 'upload');
 