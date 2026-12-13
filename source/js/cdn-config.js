/* Shared by the Hexo helper and the service worker. Increment version after changing pins or routes. */
(function (root) {
  'use strict';

  const z = 'https://s4.zstatic.net/ajax/libs/';
  const cdnjs = 'https://cdnjs.cloudflare.com/ajax/libs/';
  const npm = {
    jsdelivr: 'https://cdn.jsdelivr.net/npm/',
    fastly: 'https://fastly.jsdelivr.net/npm/',
    gcore: 'https://gcore.jsdelivr.net/npm/',
    testingcf: 'https://testingcf.jsdelivr.net/npm/',
    unpkg: 'https://unpkg.com/'
  };
  const eo = 'https://img.zmal.top/';
  const cf = 'https://imgcf.zmal.top/';
  // ESA is intentionally absent until its TLS and assets can be verified again.
  const providers = [
    { id: 'zstatic', probe: z + 'prism/1.29.0/components/prism-core.min.js' },
    { id: 'cdnjs', probe: cdnjs + 'prism/1.29.0/components/prism-core.min.js' },
    ...Object.keys(npm).map(id => ({ id, probe: npm[id] + 'prismjs@1.29.0/components/prism-core.min.js' })),
    { id: 'eo', probe: eo + '2025/0905/Arrow.175qf571ue.ico', noCors: true },
    { id: 'cf', probe: cf + '2025/0905/Arrow.175qf571ue.ico' }
  ];

  const resources = [];
  function add(key, destination, sri, urls) {
    resources.push({ key, destination, sri, urls, src: Object.values(urls)[0] });
  }
  function npmUrls(file) {
    return Object.fromEntries(Object.entries(npm).map(([id, base]) => [id, base + file]));
  }

  // cdnjs and npm ship different Vue builds. Never mix their hashes.
  const vue = 'vue/3.5.22/vue.global.prod.min.js';
  const jquery = 'jquery/3.7.1/jquery.slim.min.js';
  add('vue', 'script', 'sha384-dXO0tVOGNl1wgAWAtcOqxLmhahhsemOLpJUgOyUx7VUwhfwkaS10/zJAzmaB+wM7',
    { zstatic: z + vue, cdnjs: cdnjs + vue });
  add('jquery', 'script', 'sha384-5AkRS45j4ukf+JbWAfHL8P4onPA9p0KwwP7pUdjSQA3ss9edbJUJc/XcYAiheSSz',
    { zstatic: z + jquery, cdnjs: cdnjs + jquery, ...npmUrls('jquery@3.7.1/dist/jquery.slim.min.js') });
  add('twikoo', 'script', 'sha384-dZ/hSVfTPHuzXyECOYCetAvMd0cgqWxN5Fh+mwo86PV4GdU9xgQ/MNzh/YM/lotR',
    { zstatic: 'https://s4.zstatic.net/npm/twikoo@1.6.44/dist/twikoo.min.js', ...npmUrls('twikoo@1.6.44/dist/twikoo.min.js') });

  // Only these exact files are interchangeable, never a package prefix or arbitrary URL suffix.
  const fontFiles = {
    'font-awesome/6.4.2/css/all.min.css': 'sha256-CTSx/A06dm1B063156EVh15m6Y67pAjZZaQc89LLSrU=',
    'font-awesome/6.4.2/webfonts/fa-brands-400.ttf': 'sha256-AD8RVBhWpkmmyCNcYmbIk2IkxdYJ5RRC2iTcVVbRT78=',
    'font-awesome/6.4.2/webfonts/fa-brands-400.woff2': 'sha256-+q5vwKqUzFveUHZkfIF6IyBglqHL7aENHG89idYWPtE=',
    'font-awesome/6.4.2/webfonts/fa-regular-400.ttf': 'sha256-fYGhp8wH4asZbkBJbT9DWel1n3nY7Ig6Rmde5pkSlQs=',
    'font-awesome/6.4.2/webfonts/fa-regular-400.woff2': 'sha256-kWnYvnqBd+WpKk0Ett5/ZQS5OFc79NpYiYccTzdtOEk=',
    'font-awesome/6.4.2/webfonts/fa-solid-900.ttf': 'sha256-zqebNFyvSdYiMJi4orBNcCc+jXxrnj0Dz396JneT6ao=',
    'font-awesome/6.4.2/webfonts/fa-solid-900.woff2': 'sha256-iGyGESqATvHd0csgavTIxA40tzwmZSyiMUBKo1prMNk=',
    'font-awesome/6.4.2/webfonts/fa-v4compatibility.ttf': 'sha256-RV6OckHuzgBkPQXXi/ss7gOA19WLAw2ypd32YD9mIg4=',
    'font-awesome/6.4.2/webfonts/fa-v4compatibility.woff2': 'sha256-M1/X2a9YxE3xITL8n9dgsEr3ebbYWAvrdKtWcvRSbnc=',
    'firacode/6.2.0/woff/FiraCode-Bold.woff': 'sha256-N2AxSmEA98Bladfby2PGvnbkx1jTEZwKH00PLf1ktZo=',
    'firacode/6.2.0/woff2/FiraCode-Bold.woff2': 'sha256-13jBmAPGctKUZj6Sg8e3UswSWrJm8N245TsDnaksr2c=',
    'firacode/6.2.0/woff/FiraCode-Light.woff': 'sha256-7Oa99oIdHEGl747pAWYb+N8ICdB0+zmSzRNJt01OG2g=',
    'firacode/6.2.0/woff2/FiraCode-Light.woff2': 'sha256-46o9sGz7Gd/AsPHzg1Wt0+jR70XTrznOldnKfZYRTmw=',
    'firacode/6.2.0/woff/FiraCode-Medium.woff': 'sha256-kfHJw+uCzKWCITM2hM8CLpFphJxRAVjp8WKSnRUoa2Y=',
    'firacode/6.2.0/woff2/FiraCode-Medium.woff2': 'sha256-DgS6+5iepG6EClgeSVV7IpZioAAhSTpXRMWV0Igq3yg=',
    'firacode/6.2.0/woff/FiraCode-Regular.woff': 'sha256-5LWiDVcrf3GNZMiE5OSMt+RTA6tQciARRp7i4ZZL/20=',
    'firacode/6.2.0/woff2/FiraCode-Regular.woff2': 'sha256-ps5ZUguQ4V1wYv/vIU+UyK3VpAhcC7sWg2Au8iek0f4=',
    'firacode/6.2.0/woff/FiraCode-SemiBold.woff': 'sha256-9/CdR/QWMxpzlkHVwSIvyYnkPnqiVKn+GXfOrQEzYWw=',
    'firacode/6.2.0/woff2/FiraCode-SemiBold.woff2': 'sha256-0Wd5qm38fE7/5obs5b30sTVqc1IWfjf6JW9Zap1CjxE=',
    'firacode/6.2.0/woff/FiraCode-VF.woff': 'sha256-bJ3jURgR7LaZKDXyqMwmI8sqQbR4I9lUJ4FQu3PFPq8=',
    'firacode/6.2.0/woff2/FiraCode-VF.woff2': 'sha256-QI6HaiAvFepu4wenCmXPQM6yIsWJoLF+Cjo3Hblt1J8=',
    'firacode/6.2.0/fira_code.css': 'sha256-EtC368uzHH6bj9Yc7KEG3KId2O6PmuZdLYHZM9UTRzY='
  };
  for (const [file, hash] of Object.entries(fontFiles)) {
    const fa = file.startsWith('font-awesome/');
    const packagePath = fa ? '@fortawesome/fontawesome-free@6.4.2/' : 'firacode@6.2.0/distr/';
    const tail = file.split('/').slice(2).join('/');
    add(file, file.endsWith('.css') ? 'style' : 'font', hash,
      { zstatic: z + file, cdnjs: cdnjs + file, ...npmUrls(packagePath + tail) });
  }

  // Add the two WebPs and favicon once replication catches up and CORS + digests are confirmed.
  // Never accept an opaque response from an alternative.
  const mirroredImages = {
    '2025/0905/Arrow.175qf571ue.ico': 'sha256-HTYY5fhOQ2vQg/4Z4AefeAJza5tjDZKbUAB6Ky6KmXQ=',
    '2025/0905/brackgroud.86tzx1jeol.jpg': 'sha256-NUkY50LjOzaa8xdVbtIxhhqXWq4RxvwcW9HRT2KwSFc=',
    '2025/0905/loading.7i0qd0vvo5.gif': 'sha256-FCh5cWoziJR9vYnmSNitpETS8/0CquNmIMnFo+USLdc='
  };
  for (const [file, hash] of Object.entries(mirroredImages)) {
    add(file, 'image', hash, { eo: eo + file, cf: cf + file });
  }

  root.CDN_RACE_CONFIG = {
    enable: true, version: '2026-12-13.2', providers, resources,
    prefTTL: 30 * 60 * 1000, probeTimeout: 1500, probeSamples: 2, fetchTimeout: 3000
  };
})(typeof self === 'undefined' ? exports : self);
