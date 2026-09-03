/**
 * Daraz Seller Center — aggregate sales count per product across ALL delivered orders.
 * Run this in the DevTools Console while logged into sellercenter.daraz.pk.
 * Downloads daraz_product_sales.json (and .csv) when done.
 * Also left in window.__darazProductSales.
 */
(async function fetchAllDarazProductSales() {
  // ---- Minimal MD5 (public-domain implementation, used only for the mtop signature) ----
  function md5(inputString) {
    function rh(n){var j,s="";for(j=0;j<=3;j++)s+="0123456789abcdef".charAt((n>>(j*8+4))&0xF)+"0123456789abcdef".charAt((n>>(j*8))&0xF);return s;}
    function ad(x,y){var l=(x&0xFFFF)+(y&0xFFFF);var m=(x>>16)+(y>>16)+(l>>16);return (m<<16)|(l&0xFFFF);}
    function rl(n,c){return (n<<c)|(n>>>(32-c));}
    function cm(q,a,b,x,s,t){return ad(rl(ad(ad(a,q),ad(x,t)),s),b);}
    function ff(a,b,c,d,x,s,t){return cm((b&c)|((~b)&d),a,b,x,s,t);}
    function gg(a,b,c,d,x,s,t){return cm((b&d)|(c&(~d)),a,b,x,s,t);}
    function hh(a,b,c,d,x,s,t){return cm(b^c^d,a,b,x,s,t);}
    function ii(a,b,c,d,x,s,t){return cm(c^(b|(~d)),a,b,x,s,t);}
    function sb(x){var i,n=((x.length+8)>>6)+1,blks=new Array(n*16).fill(0);
      for(i=0;i<x.length;i++) blks[i>>2]|=x.charCodeAt(i)<<((i%4)*8);
      blks[i>>2]|=0x80<<((i%4)*8); blks[n*16-2]=x.length*8; return blks;}
    var i,x=sb(inputString),a=1732584193,b=-271733879,c=-1732584194,d=271733878,oa,ob,oc,od;
    for(i=0;i<x.length;i+=16){oa=a;ob=b;oc=c;od=d;
      a=ff(a,b,c,d,x[i+0],7,-680876936);d=ff(d,a,b,c,x[i+1],12,-389564586);c=ff(c,d,a,b,x[i+2],17,606105819);b=ff(b,c,d,a,x[i+3],22,-1044525330);
      a=ff(a,b,c,d,x[i+4],7,-176418897);d=ff(d,a,b,c,x[i+5],12,1200080426);c=ff(c,d,a,b,x[i+6],17,-1473231341);b=ff(b,c,d,a,x[i+7],22,-45705983);
      a=ff(a,b,c,d,x[i+8],7,1770035416);d=ff(d,a,b,c,x[i+9],12,-1958414417);c=ff(c,d,a,b,x[i+10],17,-42063);b=ff(b,c,d,a,x[i+11],22,-1990404162);
      a=ff(a,b,c,d,x[i+12],7,1804603682);d=ff(d,a,b,c,x[i+13],12,-40341101);c=ff(c,d,a,b,x[i+14],17,-1502002290);b=ff(b,c,d,a,x[i+15],22,1236535329);
      a=gg(a,b,c,d,x[i+1],5,-165796510);d=gg(d,a,b,c,x[i+6],9,-1069501632);c=gg(c,d,a,b,x[i+11],14,643717713);b=gg(b,c,d,a,x[i+0],20,-373897302);
      a=gg(a,b,c,d,x[i+5],5,-701558691);d=gg(d,a,b,c,x[i+10],9,38016083);c=gg(c,d,a,b,x[i+15],14,-660478335);b=gg(b,c,d,a,x[i+4],20,-405537848);
      a=gg(a,b,c,d,x[i+9],5,568446438);d=gg(d,a,b,c,x[i+14],9,-1019803690);c=gg(c,d,a,b,x[i+3],14,-187363961);b=gg(b,c,d,a,x[i+8],20,1163531501);
      a=gg(a,b,c,d,x[i+13],5,-1444681467);d=gg(d,a,b,c,x[i+2],9,-51403784);c=gg(c,d,a,b,x[i+7],14,1735328473);b=gg(b,c,d,a,x[i+12],20,-1926607734);
      a=hh(a,b,c,d,x[i+5],4,-378558);d=hh(d,a,b,c,x[i+8],11,-2022574463);c=hh(c,d,a,b,x[i+11],16,1839030562);b=hh(b,c,d,a,x[i+14],23,-35309556);
      a=hh(a,b,c,d,x[i+1],4,-1530992060);d=hh(d,a,b,c,x[i+4],11,1272893353);c=hh(c,d,a,b,x[i+7],16,-155497632);b=hh(b,c,d,a,x[i+10],23,-1094730640);
      a=hh(a,b,c,d,x[i+13],4,681279174);d=hh(d,a,b,c,x[i+0],11,-358537222);c=hh(c,d,a,b,x[i+3],16,-722521979);b=hh(b,c,d,a,x[i+6],23,76029189);
      a=hh(a,b,c,d,x[i+9],4,-640364487);d=hh(d,a,b,c,x[i+12],11,-421815835);c=hh(c,d,a,b,x[i+15],16,530742520);b=hh(b,c,d,a,x[i+2],23,-995338651);
      a=ii(a,b,c,d,x[i+0],6,-198630844);d=ii(d,a,b,c,x[i+7],10,1126891415);c=ii(c,d,a,b,x[i+14],15,-1416354905);b=ii(b,c,d,a,x[i+5],21,-57434055);
      a=ii(a,b,c,d,x[i+12],6,1700485571);d=ii(d,a,b,c,x[i+3],10,-1894986606);c=ii(c,d,a,b,x[i+10],15,-1051523);b=ii(b,c,d,a,x[i+1],21,-2054922799);
      a=ii(a,b,c,d,x[i+8],6,1873313359);d=ii(d,a,b,c,x[i+15],10,-30611744);c=ii(c,d,a,b,x[i+6],15,-1560198380);b=ii(b,c,d,a,x[i+13],21,1309151649);
      a=ii(a,b,c,d,x[i+4],6,-145523070);d=ii(d,a,b,c,x[i+11],10,-1120210379);c=ii(c,d,a,b,x[i+2],15,718787259);b=ii(b,c,d,a,x[i+9],21,-343485551);
      a=ad(a,oa);b=ad(b,ob);c=ad(c,oc);d=ad(d,od);}
    return rh(a)+rh(b)+rh(c)+rh(d);
  }

  function getMtopToken() {
    const m = document.cookie.match(/(?:^|;\s*)_m_h5_tk=([^;]+)/);
    if (!m) throw new Error('_m_h5_tk cookie not found — make sure you are logged into sellercenter.daraz.pk in this tab.');
    return decodeURIComponent(m[1]).split('_')[0];
  }

  const APP_KEY = '4272';
  const API_NAME = 'mtop.lazada.seller.order.query.list';
  const API_V = '1.0';
  const PAGE_SIZE = 20;   // matches the working request; raise cautiously if you want fewer calls
  const DELAY_MS = 350;

  function buildUrl(page, pageSize) {
    const token = getMtopToken();
    const t = Date.now().toString();
    const data = JSON.stringify({
      page, pageSize,
      filterOrderItems: true,
      sort: 'GMT_MODIFIED',
      sortOrder: 'DESC',
      tab: 'delivered',
      deliveryTabFilter: 'deliveryAll',
    });
    const sign = md5(`${token}&${t}&${APP_KEY}&${data}`);
    const params = new URLSearchParams({
      jsv: '2.6.1', appKey: APP_KEY, t, sign, v: API_V,
      timeout: '30000', H5Request: 'true',
      url: API_NAME, api: API_NAME,
      type: 'originaljson', dataType: 'json', valueType: 'original',
      'x-i18n-regionID': 'DARAZ_PK', data,
    });
    return `https://acs-m.daraz.pk/h5/${API_NAME}/${API_V}/?${params.toString()}`;
  }

  async function fetchPage(page, pageSize) {
    const res = await fetch(buildUrl(page, pageSize), {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    return res.json();
  }

  function extractItemId(sku) {
    // shopSku looks like "598132528_PK-2762569529" -> itemId is the part before "_"
    if (sku.shopSku) {
      const m = sku.shopSku.match(/^(\d+)_/);
      if (m) return m[1];
    }
    // fallback: itemUrl looks like ".../i598132528-s2762569529.html"
    if (sku.itemUrl) {
      const m = sku.itemUrl.match(/\/i(\d+)-s/);
      if (m) return m[1];
    }
    return null;
  }

  // productId -> { productId, productTitle, unitsSold, orderNumbers: Set }
  const salesMap = new Map();

  function ingestOrders(dataSource) {
    (dataSource || []).forEach((order) => {
      (order.packages || []).forEach((pkg) => {
        (pkg.skus || []).forEach((sku) => {
          const itemId = extractItemId(sku);
          if (!itemId) return;
          const qty = Number(sku.quantity) || 0;
          if (!salesMap.has(itemId)) {
            salesMap.set(itemId, {
              productId: itemId,
              productTitle: sku.productTitle || '',
              unitsSold: 0,
              orderNumbers: new Set(),
            });
          }
          const entry = salesMap.get(itemId);
          entry.unitsSold += qty;
          entry.orderNumbers.add(order.orderNumber);
        });
      });
    });
  }

  const delay = (ms) => new Promise((res) => setTimeout(res, ms));

  const first = await fetchPage(1, PAGE_SIZE);
  const firstPageInfo = first?.data?.data?.pageInfo;
  if (!firstPageInfo) { console.error('Unexpected response on page 1:', first); return; }

  const total = firstPageInfo.total;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  console.log(`Total delivered orders: ${total} — fetching ${totalPages} page(s) of ${PAGE_SIZE}...`);

  ingestOrders(first.data.data.dataSource);
  console.log(`Page 1/${totalPages} done — ${salesMap.size} distinct products so far`);

  for (let page = 2; page <= totalPages; page++) {
    await delay(DELAY_MS);
    let resp = await fetchPage(page, PAGE_SIZE);
    if (!resp?.data?.data?.dataSource) {
      console.warn(`Page ${page} returned no data, retrying once...`, resp);
      await delay(1000);
      resp = await fetchPage(page, PAGE_SIZE);
    }
    if (!resp?.data?.data?.dataSource) {
      console.error(`Page ${page} still failed — skipping.`, resp);
      continue;
    }
    ingestOrders(resp.data.data.dataSource);
    console.log(`Page ${page}/${totalPages} done — ${salesMap.size} distinct products so far`);
  }

  const results = Array.from(salesMap.values())
    .map((r) => ({
      productId: r.productId,
      productTitle: r.productTitle,
      unitsSold: r.unitsSold,
      orderCount: r.orderNumbers.size,
    }))
    .sort((a, b) => b.unitsSold - a.unitsSold);

  console.log(`Done. ${results.length} distinct products across ${total} delivered orders.`);
  console.table(results);

  // ---- Download combined JSON ----
  const jsonBlob = new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' });
  const a1 = document.createElement('a');
  a1.href = URL.createObjectURL(jsonBlob);
  a1.download = 'daraz_product_sales.json';
  a1.click();

  // ---- Download CSV too ----
  const headers = ['productId', 'productTitle', 'unitsSold', 'orderCount'];
  const csvRows = [headers.join(',')];
  results.forEach((r) => {
    const row = headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`);
    csvRows.push(row.join(','));
  });
  const csvBlob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const a2 = document.createElement('a');
  a2.href = URL.createObjectURL(csvBlob);
  a2.download = 'daraz_product_sales.csv';
  a2.click();

  window.__darazProductSales = results;
  return results;
})();