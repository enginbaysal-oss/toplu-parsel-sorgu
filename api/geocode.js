// Vercel fonksiyonu: site/adres adindan konum arama.
// Ayni soru icin: GOOGLE_MAPS_KEY ortam degiskeni VARSA Google Places (en dogru),
// YOKSA ucretsiz OpenStreetMap Nominatim kullanilir. Istemci tarafina anahtar sizmaz.
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }

  const q = (req.query && req.query.q ? String(req.query.q) : '').trim();
  const near = (req.query && req.query.near ? String(req.query.near) : '').trim();
  if (!q || q.length > 160) {
    res.statusCode = 400; res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Gecerli bir arama metni (q) gerekli.' }));
  }
  // Manisa zaten yaziliysa dokunma; degilse mahalle/il ipucu ekle.
  const hasRegion = /manisa/i.test(q) || /manisa/i.test(near);
  const query = q + (hasRegion ? '' : (near ? ', ' + near : ', Manisa, Turkiye'));
  const key = process.env.GOOGLE_MAPS_KEY || '';

  try {
    let source = '', results = [];
    if (key) {
      source = 'google';
      const u = 'https://maps.googleapis.com/maps/api/place/textsearch/json?query=' +
        encodeURIComponent(query) + '&language=tr&region=tr&key=' + encodeURIComponent(key);
      const r = await fetch(u);
      const j = await r.json();
      if (j.status && j.status !== 'OK' && j.status !== 'ZERO_RESULTS') {
        res.statusCode = 502; res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ error: 'Google: ' + j.status + (j.error_message ? (' - ' + j.error_message) : ''), source }));
      }
      results = (j.results || []).slice(0, 6).map(function (x) {
        const loc = (x.geometry && x.geometry.location) || {};
        return { name: x.name || '', address: x.formatted_address || '', lat: loc.lat, lon: loc.lng };
      });
    } else {
      source = 'osm';
      const u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=tr' +
        '&addressdetails=1&accept-language=tr&q=' + encodeURIComponent(query);
      const r = await fetch(u, { headers: { 'User-Agent': 'ParselHarita/1.0 (parsel sorgu uygulamasi)', 'Accept-Language': 'tr' } });
      const j = await r.json();
      results = (Array.isArray(j) ? j : []).map(function (x) {
        return {
          name: x.name || (x.display_name ? String(x.display_name).split(',')[0] : ''),
          address: x.display_name || '',
          lat: parseFloat(x.lat), lon: parseFloat(x.lon)
        };
      });
    }
    results = results.filter(function (x) { return isFinite(x.lat) && isFinite(x.lon); });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, max-age=3600');
    res.end(JSON.stringify({ source: source, results: results }));
  } catch (e) {
    res.statusCode = 502; res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Arama basarisiz: ' + e.message }));
  }
};
