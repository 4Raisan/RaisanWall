-- Replace the placeholder name "Raisan" with the author's real name.
-- Customized rows are left alone. RaisanWall stays the site name.
UPDATE settings SET value = 'Rashen Anupama'
  WHERE key = 'author_name' AND value = 'Raisan';
UPDATE settings SET value = 'Studying Cloud Computing at SLTC Research University in Sri Lanka, focused on cloud infrastructure, DevOps, and building useful tools. This wall is where I share those tools, offers worth a look, and thoughts along the way.'
  WHERE key = 'author_bio' AND value = 'Curious builder. Collector of useful things. Sharing what I discover along the way.';
UPDATE settings SET value = 'A little corner of the internet, curated by Rashen Anupama (@4Raisan).'
  WHERE key = 'tagline' AND value = 'A little corner of the internet, curated by Raisan.';
UPDATE settings SET value = 'https://github.com/4Raisan'
  WHERE key = 'github_url' AND value = '';
