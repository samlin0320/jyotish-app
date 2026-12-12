// SPDX-License-Identifier: AGPL-3.0-only
// 內建的地點清單。這一版只收錄臺灣各縣市與常用的海外城市；
// 其他地點請在表單中直接輸入經緯度。完整的城市搜尋（開放地名資料庫）尚未實作。
// 座標為各城市市中心的近似值（小數點後兩到四位），用於排盤已足夠。

export interface Place {
  zh: string;
  en: string;
  region: string;
  latitude: number;
  longitude: number;
  tzId: string;
}

const TW = "Asia/Taipei";

export const PLACES: Place[] = [
  { zh: "臺北市", en: "Taipei", region: "臺灣", latitude: 25.0375, longitude: 121.5637, tzId: TW },
  { zh: "新北市", en: "New Taipei", region: "臺灣", latitude: 25.012, longitude: 121.4657, tzId: TW },
  { zh: "桃園市", en: "Taoyuan", region: "臺灣", latitude: 24.9936, longitude: 121.301, tzId: TW },
  { zh: "臺中市", en: "Taichung", region: "臺灣", latitude: 24.1477, longitude: 120.6736, tzId: TW },
  { zh: "臺南市", en: "Tainan", region: "臺灣", latitude: 22.9999, longitude: 120.227, tzId: TW },
  { zh: "高雄市", en: "Kaohsiung", region: "臺灣", latitude: 22.6273, longitude: 120.3014, tzId: TW },
  { zh: "基隆市", en: "Keelung", region: "臺灣", latitude: 25.1276, longitude: 121.7392, tzId: TW },
  { zh: "新竹市", en: "Hsinchu City", region: "臺灣", latitude: 24.8138, longitude: 120.9675, tzId: TW },
  { zh: "新竹縣", en: "Hsinchu County", region: "臺灣", latitude: 24.8387, longitude: 121.0177, tzId: TW },
  { zh: "苗栗縣", en: "Miaoli", region: "臺灣", latitude: 24.5602, longitude: 120.8214, tzId: TW },
  { zh: "彰化縣", en: "Changhua", region: "臺灣", latitude: 24.0518, longitude: 120.5161, tzId: TW },
  { zh: "南投縣", en: "Nantou", region: "臺灣", latitude: 23.961, longitude: 120.9719, tzId: TW },
  { zh: "雲林縣", en: "Yunlin", region: "臺灣", latitude: 23.7092, longitude: 120.4313, tzId: TW },
  { zh: "嘉義市", en: "Chiayi City", region: "臺灣", latitude: 23.4801, longitude: 120.4491, tzId: TW },
  { zh: "嘉義縣", en: "Chiayi County", region: "臺灣", latitude: 23.4518, longitude: 120.2555, tzId: TW },
  { zh: "屏東縣", en: "Pingtung", region: "臺灣", latitude: 22.6727, longitude: 120.4885, tzId: TW },
  { zh: "宜蘭縣", en: "Yilan", region: "臺灣", latitude: 24.757, longitude: 121.753, tzId: TW },
  { zh: "花蓮縣", en: "Hualien", region: "臺灣", latitude: 23.9769, longitude: 121.6044, tzId: TW },
  { zh: "臺東縣", en: "Taitung", region: "臺灣", latitude: 22.7583, longitude: 121.1444, tzId: TW },
  { zh: "澎湖縣", en: "Penghu", region: "臺灣", latitude: 23.5711, longitude: 119.5793, tzId: TW },
  { zh: "金門縣", en: "Kinmen", region: "臺灣", latitude: 24.4321, longitude: 118.3171, tzId: TW },
  { zh: "連江縣", en: "Lienchiang (Matsu)", region: "臺灣", latitude: 26.1602, longitude: 119.9517, tzId: TW },

  { zh: "香港", en: "Hong Kong", region: "香港", latitude: 22.3193, longitude: 114.1694, tzId: "Asia/Hong_Kong" },
  { zh: "澳門", en: "Macau", region: "澳門", latitude: 22.1987, longitude: 113.5439, tzId: "Asia/Macau" },
  { zh: "北京", en: "Beijing", region: "中國", latitude: 39.9042, longitude: 116.4074, tzId: "Asia/Shanghai" },
  { zh: "上海", en: "Shanghai", region: "中國", latitude: 31.2304, longitude: 121.4737, tzId: "Asia/Shanghai" },
  { zh: "廣州", en: "Guangzhou", region: "中國", latitude: 23.1291, longitude: 113.2644, tzId: "Asia/Shanghai" },
  { zh: "深圳", en: "Shenzhen", region: "中國", latitude: 22.5431, longitude: 114.0579, tzId: "Asia/Shanghai" },
  { zh: "成都", en: "Chengdu", region: "中國", latitude: 30.5728, longitude: 104.0668, tzId: "Asia/Shanghai" },
  { zh: "東京", en: "Tokyo", region: "日本", latitude: 35.6762, longitude: 139.6503, tzId: "Asia/Tokyo" },
  { zh: "大阪", en: "Osaka", region: "日本", latitude: 34.6937, longitude: 135.5023, tzId: "Asia/Tokyo" },
  { zh: "首爾", en: "Seoul", region: "韓國", latitude: 37.5665, longitude: 126.978, tzId: "Asia/Seoul" },
  { zh: "新加坡", en: "Singapore", region: "新加坡", latitude: 1.3521, longitude: 103.8198, tzId: "Asia/Singapore" },
  { zh: "吉隆坡", en: "Kuala Lumpur", region: "馬來西亞", latitude: 3.139, longitude: 101.6869, tzId: "Asia/Kuala_Lumpur" },
  { zh: "曼谷", en: "Bangkok", region: "泰國", latitude: 13.7563, longitude: 100.5018, tzId: "Asia/Bangkok" },
  { zh: "馬尼拉", en: "Manila", region: "菲律賓", latitude: 14.5995, longitude: 120.9842, tzId: "Asia/Manila" },
  { zh: "雅加達", en: "Jakarta", region: "印尼", latitude: -6.2088, longitude: 106.8456, tzId: "Asia/Jakarta" },
  { zh: "胡志明市", en: "Ho Chi Minh City", region: "越南", latitude: 10.8231, longitude: 106.6297, tzId: "Asia/Ho_Chi_Minh" },
  { zh: "河內", en: "Hanoi", region: "越南", latitude: 21.0278, longitude: 105.8342, tzId: "Asia/Bangkok" },
  { zh: "新德里", en: "New Delhi", region: "印度", latitude: 28.6139, longitude: 77.209, tzId: "Asia/Kolkata" },
  { zh: "孟買", en: "Mumbai", region: "印度", latitude: 19.076, longitude: 72.8777, tzId: "Asia/Kolkata" },
  { zh: "清奈", en: "Chennai", region: "印度", latitude: 13.0827, longitude: 80.2707, tzId: "Asia/Kolkata" },
  { zh: "加爾各答", en: "Kolkata", region: "印度", latitude: 22.5726, longitude: 88.3639, tzId: "Asia/Kolkata" },
  { zh: "班加羅爾", en: "Bengaluru", region: "印度", latitude: 12.9716, longitude: 77.5946, tzId: "Asia/Kolkata" },
  { zh: "加德滿都", en: "Kathmandu", region: "尼泊爾", latitude: 27.7172, longitude: 85.324, tzId: "Asia/Kathmandu" },
  { zh: "杜拜", en: "Dubai", region: "阿拉伯聯合大公國", latitude: 25.2048, longitude: 55.2708, tzId: "Asia/Dubai" },
  { zh: "倫敦", en: "London", region: "英國", latitude: 51.5074, longitude: -0.1278, tzId: "Europe/London" },
  { zh: "巴黎", en: "Paris", region: "法國", latitude: 48.8566, longitude: 2.3522, tzId: "Europe/Paris" },
  { zh: "柏林", en: "Berlin", region: "德國", latitude: 52.52, longitude: 13.405, tzId: "Europe/Berlin" },
  { zh: "紐約", en: "New York", region: "美國", latitude: 40.7128, longitude: -74.006, tzId: "America/New_York" },
  { zh: "洛杉磯", en: "Los Angeles", region: "美國", latitude: 34.0522, longitude: -118.2437, tzId: "America/Los_Angeles" },
  { zh: "舊金山", en: "San Francisco", region: "美國", latitude: 37.7749, longitude: -122.4194, tzId: "America/Los_Angeles" },
  { zh: "溫哥華", en: "Vancouver", region: "加拿大", latitude: 49.2827, longitude: -123.1207, tzId: "America/Vancouver" },
  { zh: "多倫多", en: "Toronto", region: "加拿大", latitude: 43.6532, longitude: -79.3832, tzId: "America/Toronto" },
  { zh: "雪梨", en: "Sydney", region: "澳洲", latitude: -33.8688, longitude: 151.2093, tzId: "Australia/Sydney" },
  { zh: "墨爾本", en: "Melbourne", region: "澳洲", latitude: -37.8136, longitude: 144.9631, tzId: "Australia/Melbourne" },
  { zh: "奧克蘭", en: "Auckland", region: "紐西蘭", latitude: -36.8485, longitude: 174.7633, tzId: "Pacific/Auckland" },
];

/** 「台」與「臺」視為相同 */
function fold(text: string): string {
  return text.trim().toLowerCase().replaceAll("台", "臺");
}

export function searchPlaces(query: string, limit = 8): Place[] {
  const q = fold(query);
  if (!q) return PLACES.slice(0, limit);
  const starts: Place[] = [];
  const contains: Place[] = [];
  for (const p of PLACES) {
    const zh = fold(p.zh);
    const en = p.en.toLowerCase();
    if (zh.startsWith(q) || en.startsWith(q)) starts.push(p);
    else if (zh.includes(q) || en.includes(q) || fold(p.region).includes(q)) contains.push(p);
  }
  return [...starts, ...contains].slice(0, limit);
}

export function placeLabel(p: Place): string {
  return p.region === p.zh ? p.zh : `${p.zh}，${p.region}`;
}
