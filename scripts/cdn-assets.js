'use strict';

// One source for the script addresses and pins used by the template and service worker.
const path = require('node:path');
const file = path.join(hexo.theme_dir, 'source/js/cdn-config.js');
let resources;

function load() {
  delete require.cache[require.resolve(file)];
  resources = require(file).CDN_RACE_CONFIG.resources;
  const seen = new Set();
  for (const item of resources) {
    if (seen.has(item.src) || !/^sha(256|384)-[A-Za-z0-9+/]+=*$/.test(item.sri)
      || !Object.values(item.urls).every(url => url.startsWith('https://'))) {
      throw new Error('Invalid CDN route: ' + item.key);
    }
    seen.add(item.src);
  }
}

hexo.extend.filter.register('before_generate', load);
hexo.extend.helper.register('cdn_script', function (key) {
  if (!resources) load();
  const item = resources.find(asset => asset.key === key && asset.destination === 'script');
  if (!item || !item.sri.startsWith('sha384-')) throw new Error('Missing CDN script pin: ' + key);
  return item;
});
