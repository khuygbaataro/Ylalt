/** Хуулаад шууд ажиллах жишээнүүд. Хаяг нь тухайн сайтын өөрийнх. */

export const findCode = (api: string) => [
  { name: 'curl', code: `curl "${api}/listings?car=toyota.prius&price_max=30000000"` },
  { name: 'JavaScript', code: `const res = await fetch('${api}/listings?car=toyota.prius&price_max=30000000');
const { data, total } = await res.json();
for (const car of data) console.log(car.title, car.price, car.url);` },
  { name: 'PHP', code: `$json = file_get_contents('${api}/listings?car=toyota.prius&price_max=30000000');
$page = json_decode($json, true);
foreach ($page['data'] as $car) {
    echo $car['title'], ' ', $car['price'], ' ', $car['url'], PHP_EOL;
}` },
];

const CAR = `{
  "external_id": "A-1024",
  "brand": "Toyota", "model": "Prius 41", "year": 2012, "importYear": 2026,
  "price": 23800000, "mileage": 180000,
  "fuel": "hybrid", "gearbox": "automatic", "district": "bzd",
  "photos": ["https://tanai-sait.mn/zurag/1024-1.jpg"]
}`;

export const addCode = (api: string) => [
  { name: 'curl', code: `# mashin.json файлд:
${CAR}

curl -X POST ${api}/listings \\
  -H "Authorization: Bearer $YLALT_KEY" \\
  -H "Content-Type: application/json" \\
  --data-binary @mashin.json

# Хариунд ирсэн id-гаар нийтэлнэ:
curl -X POST ${api}/listings/10001/publish \\
  -H "Authorization: Bearer $YLALT_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"consent": true}'` },
  { name: 'JavaScript', code: `const send = async (path, body) => {
  const res = await fetch('${api}' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.YLALT_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error.message);
  return json;
};

const car = await send('/listings', ${CAR});
if (Object.keys(car.missing).length === 0) {
  await send('/listings/' + car.id + '/publish', { consent: true });
}` },
  { name: 'PHP', code: `function send(string $path, array $body): array {
    $ch = curl_init('${api}' . $path);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . getenv('YLALT_KEY'), 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($body),
    ]);
    $json = json_decode(curl_exec($ch), true);
    if (isset($json['error'])) throw new Exception($json['error']['message']);
    return $json;
}

$car = send('/listings', [
    'external_id' => 'A-1024',
    'brand' => 'Toyota', 'model' => 'Prius 41', 'year' => 2012, 'importYear' => 2026,
    'price' => 23800000, 'mileage' => 180000,
    'fuel' => 'hybrid', 'gearbox' => 'automatic', 'district' => 'bzd',
    'photos' => ['https://tanai-sait.mn/zurag/1024-1.jpg'],
]);
if (!$car['missing']) send('/listings/' . $car['id'] . '/publish', ['consent' => true]);` },
];

export const verifyCode = [
  { name: 'JavaScript', code: `import { createHmac, timingSafeEqual } from 'node:crypto';

// body нь JSON болгохоос өмнөх эх бичвэр байна.
function isFromYlalt(header, body, secret) {
  const [, t, v1] = /^t=(\\d+),v1=([0-9a-f]{64})$/.exec(header ?? '') ?? [];
  if (!t || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const mine = createHmac('sha256', secret).update(t + '.' + body).digest();
  return timingSafeEqual(mine, Buffer.from(v1, 'hex'));
}` },
  { name: 'PHP', code: `$body = file_get_contents('php://input');
$header = $_SERVER['HTTP_X_YLALT_SIGNATURE'] ?? '';
$ok = preg_match('/^t=(\\d+),v1=([0-9a-f]{64})$/', $header, $m)
    && abs(time() - (int) $m[1]) <= 300
    && hash_equals(hash_hmac('sha256', $m[1] . '.' . $body, getenv('YLALT_SECRET')), $m[2]);
http_response_code($ok ? 200 : 401);` },
];

export const feedCode = [{ name: 'JSON', code: `{
  "listings": [
    {
      "id": "A-1024",
      "brand": "Toyota", "model": "Prius 41", "year": 2012, "importYear": 2026,
      "price": 23800000, "mileage": 180000,
      "fuel": "hybrid", "gearbox": "automatic",
      "status": "available",
      "url": "https://tanai-sait.mn/mashin/1024",
      "photos": ["https://tanai-sait.mn/zurag/1024-1.jpg"]
    }
  ]
}` }];

export const mcpCode = (url: string) => [
  { name: 'Claude Code', code: `claude mcp add --transport http ylalt ${url}` },
  { name: 'Тохиргооны файл', code: `{
  "mcpServers": {
    "ylalt": { "type": "http", "url": "${url}" }
  }
}` },
];
