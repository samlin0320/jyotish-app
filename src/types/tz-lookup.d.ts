// SPDX-License-Identifier: AGPL-3.0-only
declare module "tz-lookup" {
  /** 由經緯度查 IANA 時區識別碼；座標超出範圍時丟出例外 */
  export default function tzlookup(latitude: number, longitude: number): string;
}
