// Singapore and Vietnam banks. Logos live in public/banks/ (site favicons: an icon without the name stays readable small;
// a VN bank with no good favicon keeps its vietqr.io wordmark), so they work offline.
export type Region = 'sg' | 'vn';
export interface Bank { id: string; region: Region; name: string; full?: string; logo?: string } // no logo: an icon is shown

const make = (region: Region) => (code: string, name: string, full?: string, logo: string | null = `/banks/${region}-${code}.png`): Bank =>
  ({ id: `${region}-${code}`, region, name, full, logo: logo ?? undefined });
const sg = make('sg');
const vn = make('vn');

// ids are saved in the user's data: never rename one
export const BANKS: Bank[] = [
  sg('dbs', 'DBS'),
  sg('posb', 'POSB'),
  sg('ocbc', 'OCBC'),
  sg('uob', 'UOB', 'United Overseas Bank', '/banks/vn-uob.png'),
  sg('gxs', 'GXS'),
  sg('maribank', 'MariBank'),
  sg('trust', 'Trust Bank'),
  sg('anext', 'ANEXT Bank'),
  sg('glbank', 'GLDB', 'Green Link Digital Bank', null),
  sg('hlf', 'Hong Leong Finance'),
  sg('boc', 'Bank of China', undefined, null),
  sg('cimb', 'CIMB'),
  sg('citibank', 'Citibank'),
  sg('hsbc', 'HSBC'),
  sg('icbc', 'ICBC'),
  sg('maybank', 'Maybank'),
  sg('rhb', 'RHB'),
  sg('sbi', 'State Bank of India'),
  sg('sc', 'Standard Chartered'),
  vn('vcb', 'Vietcombank', 'Ngoại Thương Việt Nam'),
  vn('icb', 'VietinBank', 'Công Thương Việt Nam'),
  vn('bidv', 'BIDV', 'Đầu tư và Phát triển Việt Nam'),
  vn('vba', 'Agribank', 'Nông nghiệp và Phát triển Nông thôn'),
  vn('tcb', 'Techcombank', 'Kỹ Thương'),
  vn('mb', 'MB Bank', 'Quân Đội'),
  vn('acb', 'ACB', 'Á Châu'),
  vn('vpb', 'VPBank', 'Việt Nam Thịnh Vượng'),
  vn('tpb', 'TPBank', 'Tiên Phong'),
  vn('stb', 'Sacombank', 'Sài Gòn Thương Tín'),
  vn('hdb', 'HDBank', 'Phát triển TP.HCM'),
  vn('vib', 'VIB', 'Quốc Tế'),
  vn('shb', 'SHB', 'Sài Gòn - Hà Nội'),
  vn('msb', 'MSB', 'Hàng Hải'),
  vn('ocb', 'OCB', 'Phương Đông'),
  vn('eib', 'Eximbank', 'Xuất Nhập Khẩu'),
  vn('lpb', 'LPBank', 'Lộc Phát'),
  vn('seab', 'SeABank', 'Đông Nam Á'),
  vn('nab', 'Nam A Bank', 'Nam Á'),
  vn('abb', 'ABBANK', 'An Bình'),
  vn('bab', 'Bac A Bank', 'Bắc Á'),
  vn('vab', 'VietABank', 'Việt Á'),
  vn('vietbank', 'VietBank', 'Việt Nam Thương Tín'),
  vn('vccb', 'BVBank', 'Bản Việt'),
  vn('bvb', 'BaoViet Bank', 'Bảo Việt'),
  vn('klb', 'KienlongBank', 'Kiên Long'),
  vn('pgb', 'PGBank', 'Thịnh vượng và Phát triển'),
  vn('ncb', 'NCB', 'Quốc Dân'),
  vn('sgicb', 'Saigonbank', 'Sài Gòn Công Thương'),
  vn('scb', 'SCB', 'Sài Gòn'),
  vn('pvcb', 'PVcomBank', 'Đại Chúng'),
  vn('mbv', 'MBV', 'Việt Nam Hiện Đại'),
  vn('gpb', 'GPBank', 'Dầu Khí Toàn Cầu'),
  vn('cbb', 'VCBNeo', 'Ngoại thương Công nghệ số, CBBank'),
  vn('vikki', 'Vikki Bank', 'Đông Á'),
  vn('coopbank', 'Co-opBank', 'Hợp tác xã Việt Nam'),
  vn('vbsp', 'VBSP', 'Chính sách Xã hội'),
  vn('cake', 'Cake', 'Cake by VPBank'),
  vn('ubank', 'Ubank', 'Ubank by VPBank'),
  vn('timo', 'Timo'),
  vn('shbvn', 'Shinhan Bank'),
  vn('wvn', 'Woori Bank'),
  vn('kbhn', 'Kookmin Bank'),
  vn('kbank', 'KBank', 'Kasikornbank'),
  vn('pbvn', 'Public Bank'),
  vn('hlbvn', 'Hong Leong Bank'),
  vn('cimb', 'CIMB'),
  vn('hsbc', 'HSBC'),
  vn('scvn', 'Standard Chartered'),
  vn('uob', 'UOB', 'United Overseas Bank'),
  vn('dbs', 'DBS'),
  vn('citibank', 'Citibank'),
  vn('ivb', 'Indovina Bank'),
  vn('vrb', 'VRB', 'Liên doanh Việt - Nga'),
];

// brand colors for the account cards, picked by eye; a bank not listed keeps the theme card
export const BANK_COLORS: Record<string, string> = Object.fromEntries(
  Object.entries({
    da291c: 'sg-dbs sg-ocbc vn-tcb vn-hdb vn-seab vn-msb vn-vba vn-pgb sg-hsbc vn-hsbc sg-icbc vn-scb',
    '00539f': 'sg-posb vn-icb vn-acb vn-scvn vn-nab vn-vietbank vn-gpb vn-vrb vn-mbv',
    '002f6c': 'sg-uob vn-uob sg-citibank vn-citibank sg-sbi vn-ivb vn-ncb vn-vccb vn-pbvn vn-hlbvn sg-hlf',
    '007b40': 'vn-vcb sg-maribank vn-ocb vn-vpb vn-kbhn sg-anext',
    '006b68': 'vn-bidv vn-bvb vn-abb',
    '141ed2': 'vn-mb sg-trust',
    '5e2590': 'vn-tpb sg-gxs vn-timo vn-cake',
    e65c00: 'vn-shb vn-shbvn vn-lpb vn-eib sg-rhb vn-vib vn-klb',
    ffc20e: 'sg-maybank vn-kbank vn-pvcb',
    '0046ff': 'vn-wvn vn-stb vn-ubank vn-coopbank',
    '8a1538': 'vn-cimb sg-cimb sg-boc vn-bab sg-sc vn-dbs',
  }).flatMap(([color, ids]) => ids.split(' ').map(id => [id, `#${color}`])),
);

// a soft glow behind the logo, as a style; a little white keeps navy visible on the dark card
export function glowOf(bankId: string) {
  const color = BANK_COLORS[bankId];
  return color ? { backgroundImage: `radial-gradient(75% 140px at 0% 0%, color-mix(in srgb, color-mix(in srgb, ${color}, white 15%) 55%, transparent), transparent)` } : undefined;
}
