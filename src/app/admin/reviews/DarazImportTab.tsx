"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Copy,
  Check,
  Upload,
  Loader2,
  ExternalLink,
  FileJson,
  Star,
  AlertTriangle,
} from "lucide-react";
import { importDarazReviews, type ImportResult } from "./actions";

type ReviewRow = {
  orderId: string | number;
  buyerName: string;
  productId: string | number;
  overallRating: number | null;
  productRating: number | null;
  comment: string;
  reviewImages: string[];
  created: string;
  sellerReply: string | null;
};

const SCRIPT = `(async function() {
  // MD5 hash implementation
  function md5(str) {
    function L(k,d){return(k<<d)|(k>>>(32-d))}
    function K(G,k){var I,d,F,H,x;F=(G&2147483648);H=(k&2147483648);I=(G&1073741824);d=(k&1073741824);x=(G&1073741823)+(k&1073741823);if(I&d)return(x^2147483648^F^H);if(I|d){if(x&1073741824)return(x^3221225472^F^H);else return(x^1073741824^F^H)}else return(x^F^H)}
    function aa(a,b,c,d,x,s,ac){a=K(a,K(K(b&c|~b&d,x),ac));return K(L(a,s),b)}
    function bb(a,b,c,d,x,s,ac){a=K(a,K(K(b&d|c&~d,x),ac));return K(L(a,s),b)}
    function cc(a,b,c,d,x,s,ac){a=K(a,K(K(b^c^d,x),ac));return K(L(a,s),b)}
    function dd(a,b,c,d,x,s,ac){a=K(a,K(K(c^(b|~d),x),ac));return K(L(a,s),b)}
    function ConvertToWordArray(str){var lWordCount;var lMessageLength=str.length;var lNumberOfWords_temp1=lMessageLength+8;var lNumberOfWords_temp2=(lNumberOfWords_temp1-(lNumberOfWords_temp1%64))/64;var lNumberOfWords=(lNumberOfWords_temp2+1)*16;var lWordArray=Array(lNumberOfWords-1);var lBytePosition=0;var lByteCount=0;while(lByteCount<lMessageLength){lWordCount=(lByteCount-(lByteCount%4))/4;lBytePosition=(lByteCount%4)*8;lWordArray[lWordCount]=(lWordArray[lWordCount]|(str.charCodeAt(lByteCount)<<lBytePosition));lByteCount++}lWordCount=(lByteCount-(lByteCount%4))/4;lBytePosition=(lByteCount%4)*8;lWordArray[lWordCount]=lWordArray[lWordCount]|(128<<lBytePosition);lWordArray[lNumberOfWords-2]=lMessageLength<<3;lWordArray[lNumberOfWords-1]=lMessageLength>>>29;return lWordArray}
    function WordToHex(lValue){var WordToHexValue="",WordToHexValue_temp="",lByte,lCount;for(lCount=0;lCount<=3;lCount++){lByte=(lValue>>>(lCount*8))&255;WordToHexValue_temp="0"+lByte.toString(16);WordToHexValue=WordToHexValue+WordToHexValue_temp.substr(WordToHexValue_temp.length-2,2)}return WordToHexValue}
    var x=ConvertToWordArray(str);var a=0x67452301,b=0xEFCDAB89,c=0x98BADCFE,d=0x10325476;
    var S11=7,S12=12,S13=17,S14=22,S21=5,S22=9,S23=14,S24=20,S31=4,S32=11,S33=16,S34=23,S41=6,S42=10,S43=15,S44=21;
    for(var k=0;k<x.length;k+=16){var AA=a,BB=b,CC=c,DD=d;
    a=aa(a,b,c,d,x[k],S11,0xD76AA478);d=aa(d,a,b,c,x[k+1],S12,0xE8C7B756);c=aa(c,d,a,b,x[k+2],S13,0x242070DB);b=aa(b,c,d,a,x[k+3],S14,0xC1BDCEEE);a=aa(a,b,c,d,x[k+4],S11,0xF57C0FAF);d=aa(d,a,b,c,x[k+5],S12,0x4787C62A);c=aa(c,d,a,b,x[k+6],S13,0xA8304613);b=aa(b,c,d,a,x[k+7],S14,0xFD469501);a=aa(a,b,c,d,x[k+8],S11,0x698098D8);d=aa(d,a,b,c,x[k+9],S12,0x8B44F7AF);c=aa(c,d,a,b,x[k+10],S13,0xFFFF5BB1);b=aa(b,c,d,a,x[k+11],S14,0x895CD7BE);a=aa(a,b,c,d,x[k+12],S11,0x6B901122);d=aa(d,a,b,c,x[k+13],S12,0xFD987193);c=aa(c,d,a,b,x[k+14],S13,0xA679438E);b=aa(b,c,d,a,x[k+15],S14,0x49B40821);
    a=bb(a,b,c,d,x[k+1],S21,0xF61E2562);d=bb(d,a,b,c,x[k+6],S22,0xC040B340);c=bb(c,d,a,b,x[k+11],S23,0x265E5A51);b=bb(b,c,d,a,x[k],S24,0xE9B6C7AA);a=bb(a,b,c,d,x[k+5],S21,0xD62F105D);d=bb(d,a,b,c,x[k+10],S22,0x02441453);c=bb(c,d,a,b,x[k+15],S23,0xD8A1E681);b=bb(b,c,d,a,x[k+4],S24,0xE7D3FBC8);a=bb(a,b,c,d,x[k+9],S21,0x21E1CDE6);d=bb(d,a,b,c,x[k+14],S22,0xC33707D6);c=bb(c,d,a,b,x[k+3],S23,0xF4D50D87);b=bb(b,c,d,a,x[k+8],S24,0x455A14ED);a=bb(a,b,c,d,x[k+13],S21,0xA9E3E905);d=bb(d,a,b,c,x[k+2],S22,0xFCEFA3F8);c=bb(c,d,a,b,x[k+7],S23,0x676F02D9);b=bb(b,c,d,a,x[k+12],S24,0x8D2A4C8A);
    a=cc(a,b,c,d,x[k+5],S31,0xFFFA3942);d=cc(d,a,b,c,x[k+8],S32,0x8771F681);c=cc(c,d,a,b,x[k+11],S33,0x6D9D6122);b=cc(b,c,d,a,x[k+14],S34,0xFDE5380C);a=cc(a,b,c,d,x[k+1],S31,0xA4BEEA44);d=cc(d,a,b,c,x[k+4],S32,0x4BDECFA9);c=cc(c,d,a,b,x[k+7],S33,0xF6BB4B60);b=cc(b,c,d,a,x[k+10],S34,0xBEBFBC70);a=cc(a,b,c,d,x[k+13],S31,0x289B7EC6);d=cc(d,a,b,c,x[k],S32,0xEAA127FA);c=cc(c,d,a,b,x[k+3],S33,0xD4EF3085);b=cc(b,c,d,a,x[k+6],S34,0x04881D05);a=cc(a,b,c,d,x[k+9],S31,0xD9D4D039);d=cc(d,a,b,c,x[k+12],S32,0xE6DB99E5);c=cc(c,d,a,b,x[k+15],S33,0x1FA27CF8);b=cc(b,c,d,a,x[k+2],S34,0xC4AC5665);
    a=dd(a,b,c,d,x[k],S41,0xF4292244);d=dd(d,a,b,c,x[k+7],S42,0x432AFF97);c=dd(c,d,a,b,x[k+14],S43,0xAB9423A7);b=dd(b,c,d,a,x[k+5],S44,0xFC93A039);a=dd(a,b,c,d,x[k+12],S41,0x655B59C3);d=dd(d,a,b,c,x[k+3],S42,0x8F0CCC92);c=dd(c,d,a,b,x[k+10],S43,0xFFEFF47D);b=dd(b,c,d,a,x[k+1],S44,0x85845DD1);a=dd(a,b,c,d,x[k+8],S41,0x6FA87E4F);d=dd(d,a,b,c,x[k+15],S42,0xFE2CE6E0);c=dd(c,d,a,b,x[k+6],S43,0xA3014314);b=dd(b,c,d,a,x[k+13],S44,0x4E0811A1);a=dd(a,b,c,d,x[k+4],S41,0xF7537E82);d=dd(d,a,b,c,x[k+11],S42,0xBD3AF235);c=dd(c,d,a,b,x[k+2],S43,0x2AD7D2BB);b=dd(b,c,d,a,x[k+9],S44,0xEB86D391);
    a=K(a,AA);b=K(b,BB);c=K(c,CC);d=K(d,DD)}
    return(WordToHex(a)+WordToHex(b)+WordToHex(c)+WordToHex(d)).toLowerCase();
  }

  var tk = document.cookie.match(/(?:^|;\\s*)_m_h5_tk=([^;]+)/);
  if (!tk) throw new Error('Not logged in');
  var token = decodeURIComponent(tk[1]).split('_')[0];
  var AK = '4272';
  var AN = 'mtop.lazada.review.sellercenter.reviewmanage.allreviews.list';
  var PS = 50, D = 350;

  function url(c) {
    var t = Date.now();
    var d = JSON.stringify({ current: c, pageSize: PS });
    var s = md5(token + '&' + t + '&' + AK + '&' + d);
    return 'https://acs-m.daraz.pk/h5/' + AN + '/1.0/?jsv=2.6.1&appKey=' + AK + '&t=' + t + '&sign=' + s + '&v=1.0&timeout=30000&H5Request=true&url=' + AN + '&api=' + AN + '&type=originaljson&dataType=json&valueType=original&x-i18n-regionID=DARAZ_PK&data=' + encodeURIComponent(d);
  }

  function flat(item) {
    var b = item.buyer || {}, p = item.product || {}, r = item.ratings || {};
    return (item.reviews || []).map(function(rv) {
      return {
        orderId: (item.order && item.order.orderId) || '',
        buyerName: b.buyerName || '',
        productId: p.itemId || '',
        overallRating: r.overallRating || null,
        productRating: r.productRating || null,
        comment: (rv.reviewContentList || []).map(function(c) { return c.content; }).filter(Boolean).join(' ').trim(),
        reviewImages: rv.reviewImages || [],
        created: rv.firstWriteTime || '',
        sellerReply: rv.sellerReply || ''
      };
    });
  }

  var p1 = await (await fetch(url(1), { credentials: 'include', headers: { Accept: 'application/json' } })).json();
  if (!p1 || !p1.data || !p1.data.data) { console.error('Failed:', p1); return; }
  var total = (p1.data.pageInfo && p1.data.pageInfo.total) || p1.data.data.length;
  var pages = Math.ceil(total / PS), all = [];
  p1.data.data.forEach(function(i) { all.push(...flat(i)); });
  for (var pg = 2; pg <= pages; pg++) {
    await new Promise(function(r) { setTimeout(r, D); });
    var resp = await (await fetch(url(pg), { credentials: 'include', headers: { Accept: 'application/json' } })).json();
    if (resp && resp.data && resp.data.data) resp.data.data.forEach(function(i) { all.push(...flat(i)); });
  }
  var blob = new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'daraz_reviews.json';
  a.click();
  console.log('Done. ' + all.length + ' reviews downloaded.');
  window.__darazReviews = all;
  return all;
})();`;

export function DarazImportTab() {
  const [copied, setCopied] = React.useState(false);
  const [reviews, setReviews] = React.useState<ReviewRow[]>([]);
  const [importing, setImporting] = React.useState(false);
  const [result, setResult] = React.useState<ImportResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  async function handleCopy() {
    await navigator.clipboard.writeText(SCRIPT);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("Script copied to clipboard");
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setReviews([]);
    setResult(null);
    setError(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(String(ev.target?.result));
        if (!Array.isArray(data)) {
          setError("File must contain a JSON array of reviews");
          return;
        }
        setReviews(data);
        toast.success(`Loaded ${data.length} review(s) from file`);
      } catch {
        setError("Invalid JSON file");
      }
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    if (reviews.length === 0) return;
    setImporting(true);
    setResult(null);
    try {
      const res = await importDarazReviews(reviews);
      setResult(res);
      if (res.imported > 0) toast.success(`Imported ${res.imported} review(s)`);
      if (res.skipped > 0) toast.info(`Skipped ${res.skipped} duplicate(s)`);
      if (res.unmatched > 0) toast.warning(`${res.unmatched} review(s) didn't match any website product`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Instructions */}
      <div className="rounded-lg border border-border bg-background p-5 space-y-3">
        <h3 className="text-sm font-medium text-foreground">How to import Daraz reviews</h3>
        <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
          <li>
            Go to{" "}
            <a
              href="https://sellercenter.daraz.pk/apps/review/management"
              target="_blank"
              rel="noopener noreferrer"
              className="text-rose-petal hover:underline inline-flex items-center gap-1"
            >
              Daraz Seller Center — Review Management
              <ExternalLink className="w-3 h-3" />
            </a>
          </li>
          <li>Open DevTools Console (F12 → Console tab)</li>
          <li>Paste the script below and press Enter</li>
          <li>A <code className="bg-muted px-1 rounded text-xs">daraz_reviews.json</code> file will download</li>
          <li>Upload that file below and click Import</li>
        </ol>
      </div>

      {/* Copy Script */}
      <div className="rounded-lg border border-border bg-background p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">Console Script</h3>
          <Button variant="outline" size="sm" onClick={handleCopy} className="gap-2">
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied!" : "Copy script"}
          </Button>
        </div>
        <pre className="bg-muted rounded-md p-3 text-xs overflow-x-auto max-h-40 leading-relaxed">
          <code>{SCRIPT}</code>
        </pre>
      </div>

      {/* Upload */}
      <div className="rounded-lg border border-border bg-background p-5 space-y-3">
        <h3 className="text-sm font-medium text-foreground">Upload JSON file</h3>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleFileChange}
          className="hidden"
        />
        <Button
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          className="gap-2"
        >
          <Upload className="w-4 h-4" />
          Choose daraz_reviews.json
        </Button>

        {error && (
          <p className="text-sm text-destructive flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" /> {error}
          </p>
        )}

        {reviews.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {reviews.length} review(s) loaded. Preview:
            </p>
            <div className="max-h-64 overflow-y-auto space-y-2 border border-border rounded-md p-3">
              {reviews.slice(0, 20).map((r, i) => (
                <div key={i} className="flex items-start gap-3 text-xs">
                  <div className="flex items-center gap-0.5 shrink-0">
                    {Array.from({ length: 5 }, (_, j) => (
                      <Star
                        key={j}
                        className={`w-3 h-3 ${j < (r.overallRating ?? r.productRating ?? 0) ? "fill-amber-400 text-amber-400" : "text-muted"}`}
                      />
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate">
                      {r.buyerName || "Anonymous"} — #{r.productId}
                    </p>
                    {r.comment && (
                      <p className="text-muted-foreground truncate">{r.comment}</p>
                    )}
                  </div>
                  <span className="text-muted-foreground shrink-0">
                    {r.reviewImages?.length ?? 0} img
                  </span>
                </div>
              ))}
              {reviews.length > 20 && (
                <p className="text-xs text-muted-foreground text-center">
                  …and {reviews.length - 20} more
                </p>
              )}
            </div>

            <Button onClick={handleImport} disabled={importing} className="gap-2">
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileJson className="w-4 h-4" />
              )}
              {importing ? "Importing..." : `Import ${reviews.length} review(s)`}
            </Button>
          </div>
        )}
      </div>

      {/* Result */}
      {result && (
        <div className="rounded-lg border border-border bg-background p-5 space-y-2 text-sm">
          <h3 className="font-medium text-foreground">Import Results</h3>
          <div className="flex gap-4 text-muted-foreground">
            <span className="text-green-600">{result.imported} imported</span>
            <span>{result.skipped} skipped (duplicates)</span>
            <span>{result.unmatched} unmatched (no website product)</span>
          </div>
          {result.errors.length > 0 && (
            <div className="mt-2 space-y-1">
              {result.errors.map((msg, i) => (
                <p key={i} className="text-xs text-destructive">{msg}</p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
