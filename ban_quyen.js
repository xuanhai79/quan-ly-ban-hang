// Ban quyen ban DIEN THOAI (ban ban): dung thu 3 ngay, sau do phai nhap key "BH-..." do nguoi ban tao.
// Key = 14 byte noi dung (2 | goi | han dung giay unix, 0 = vinh vien | 8 byte Ma may) + chu ky Ed25519 64 byte, ma hoa base32.
// Ma may: 8 byte ngau nhien tao lan dau, luu trong dien thoai (IndexedDB 'lic' + localStorage). Kiem chu ky ngay trong trinh duyet.
(function () {
  'use strict';
  const KHOA_CONG_KHAI = '2acdbd7bb94b0a9714ca6773470afef119a325982fe6e2c8c3d104fd379e6e31';  // tao_ban_dien_thoai.py thay bang khoa trong khoa_cong_khai.py
  const TIEN_TO = 'BH';
  const NGAY_THU = 3;
  const ZALO = '0393 426 168';
  const GOI = {0: 'Dùng thử', 1: 'Pro', 2: 'Doanh nghiệp'};
  const GIA = [['1 tháng', '200.000đ'], ['1 năm', '2.000.000đ']];  // ong chu chot 01/12

  // ---------- Ed25519 kiem chu ky (BigInt, toa do mo rong) ----------
  const q = 2n ** 255n - 19n;
  const L = 2n ** 252n + 27742317777372353535851937790883648493n;
  const md = (a, m = q) => { a %= m; return a < 0n ? a + m : a; };
  function mu(b, e, m = q) { let r = 1n; b = md(b, m); while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
  const nd = x => mu(x, q - 2n);
  const D = md(-121665n * nd(121666n));
  const D2 = md(2n * D);
  const I = mu(2n, (q - 1n) / 4n);
  function xTuY(y) {
    const xx = md((y * y - 1n) * nd(D * y * y + 1n));
    let x = mu(xx, (q + 3n) / 8n);
    if (md(x * x - xx) !== 0n) x = md(x * I);
    if (x & 1n) x = q - x;
    return x;
  }
  const By = md(4n * nd(5n));
  const B = [xTuY(By), By, 1n, md(xTuY(By) * By)];
  function cong(P, Q) {
    const [X1, Y1, Z1, T1] = P, [X2, Y2, Z2, T2] = Q;
    const a = md((Y1 - X1) * (Y2 - X2)), b = md((Y1 + X1) * (Y2 + X2)), c = md(T1 * D2 * T2), d = md(Z1 * 2n * Z2);
    const e = b - a, f = d - c, g = d + c, h = b + a;
    return [md(e * f), md(g * h), md(f * g), md(e * h)];
  }
  function nhan(P, k) { let R = [0n, 1n, 1n, 0n]; while (k > 0n) { if (k & 1n) R = cong(R, P); P = cong(P, P); k >>= 1n; } return R; }
  function bang(P, Q) { return md(P[0] * Q[2] - Q[0] * P[2]) === 0n && md(P[1] * Q[2] - Q[1] * P[2]) === 0n; }
  const leInt = b => { let n = 0n; for (let i = b.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(b[i]); return n; };
  function giaiDiem(b) {
    let y = leInt(b);
    const dau = y >> 255n; y &= (1n << 255n) - 1n;
    if (y >= q) throw 0;
    let x = xTuY(y);
    if ((x & 1n) !== dau) x = q - x;
    if (md(-x * x + y * y - 1n - D * x * x * y * y) !== 0n) throw 0;
    return [x, y, 1n, md(x * y)];
  }
  async function kiemChuKy(pk, msg, sig) {
    try {
      if (sig.length !== 64 || pk.length !== 32) return false;
      const R = giaiDiem(sig.slice(0, 32)), A = giaiDiem(pk);
      const S = leInt(sig.slice(32));
      if (S >= L) return false;
      const buf = new Uint8Array(32 + 32 + msg.length);
      buf.set(sig.slice(0, 32)); buf.set(pk, 32); buf.set(msg, 64);
      const h = md(leInt(new Uint8Array(await crypto.subtle.digest('SHA-512', buf))), L);
      return bang(nhan(B, S), cong(R, nhan(A, h)));
    } catch (e) { return false; }
  }
  const hexBytes = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
  const bytesHex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
  function b32(s) {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = 0, v = 0; const out = [];
    for (const c of s) { const i = A.indexOf(c); if (i < 0) throw 0; v = (v << 5) | i; bits += 5; if (bits >= 8) { out.push((v >> (bits - 8)) & 255); bits -= 8; } }
    return new Uint8Array(out);
  }

  async function docKey(key) {
    if (!/^[0-9a-f]{64}$/.test(KHOA_CONG_KHAI)) throw new Error('App chưa có khoá công khai (người bán chưa cấu hình).');
    if (!window.crypto || !crypto.subtle) throw new Error('Cần mở app bằng đường link https để kiểm tra key.');
    let than = String(key || '').toUpperCase().replace(/[\s-]/g, '');
    if (!than.startsWith(TIEN_TO)) throw new Error('Key phải bắt đầu bằng ' + TIEN_TO + '-');
    let raw; try { raw = b32(than.slice(TIEN_TO.length)); } catch (e) { throw new Error('Key không đúng định dạng.'); }
    if (raw.length !== 78 || raw[0] !== 2) throw new Error('Key không đúng định dạng.');
    const nd = raw.slice(0, 14), ky = raw.slice(14);
    if (!(await kiemChuKy(hexBytes(KHOA_CONG_KHAI), nd, ky))) throw new Error('Key không hợp lệ (sai chữ ký).');
    const het = ((nd[2] << 24) >>> 0) + (nd[3] << 16) + (nd[4] << 8) + nd[5];
    return {goi: GOI[nd[1]] || 'Pro', het: het || 0, may: bytesHex(nd.slice(6, 14))};
  }

  // ---------- luu tru ----------
  const ls = {doc: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, ghi: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }};
  let LIC = null;
  async function docLic() {
    LIC = (await CUC_BO.kvDoc('lic')) || {};
    let may = LIC.ma_may || ls.doc('qlbh_ma_may');
    if (!/^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/.test(may || '')) {
      const b = crypto.getRandomValues(new Uint8Array(8));
      may = bytesHex(b).match(/..../g).join('-');
    }
    LIC.ma_may = may; ls.ghi('qlbh_ma_may', may);
    if (!LIC.key && ls.doc('qlbh_key')) LIC.key = ls.doc('qlbh_key');
    const nay = Math.floor(Date.now() / 1000);
    const moc = [LIC.dt, +ls.doc('qlbh_dt') || 0, await CUC_BO.mocDungThu(0)].filter(x => x > 0);
    LIC.dt = moc.length ? Math.min(...moc) : nay;
    ls.ghi('qlbh_dt', String(LIC.dt));
    await CUC_BO.mocDungThu(LIC.dt);
    LIC.seen = Math.max(LIC.seen || 0, +ls.doc('qlbh_seen') || 0);
    await luuLic();
  }
  async function luuLic() { await CUC_BO.kvGhi('lic', LIC); if (LIC.key) ls.ghi('qlbh_key', LIC.key); ls.ghi('qlbh_seen', String(LIC.seen || 0)); }

  // ---------- trang thai ----------
  let TT = {khoa: false, kieu: 'dang_kiem'};
  async function kiem() {
    const nay = Math.floor(Date.now() / 1000);
    if (LIC.seen && nay < LIC.seen - 3600) { TT = {khoa: true, kieu: 'chinh_gio', chu: 'Giờ trên điện thoại bị chỉnh lùi. Hãy để giờ tự động rồi mở lại app.'}; return TT; }
    if (nay > (LIC.seen || 0) + 60) { LIC.seen = nay; await luuLic(); }
    let loiKey = '';
    if (LIC.key) {
      try {
        const k = await docKey(LIC.key);
        if (k.may !== LIC.ma_may.replace(/-/g, '')) loiKey = 'Key này của máy khác.';
        else if (k.het && k.het < nay) loiKey = 'Key đã hết hạn ngày ' + ngay(k.het) + '.';
        else { TT = {khoa: false, kieu: 'key', het: k.het, goi: k.goi}; return TT; }
      } catch (e) { loiKey = e.message; }
    }
    const con = LIC.dt + NGAY_THU * 86400 - nay;
    if (con > 0) TT = {khoa: false, kieu: 'thu', con, loiKey};
    else TT = {khoa: true, kieu: 'het_thu', chu: loiKey ? loiKey + ' Hết hạn dùng thử.' : 'Đã hết ' + NGAY_THU + ' ngày dùng thử.'};
    return TT;
  }
  const ngay = ts => { const d = new Date(ts * 1000); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };
  const conLai = s => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600); return d ? d + ' ngày ' + h + ' giờ' : h ? h + ' giờ' : Math.max(1, Math.floor(s / 60)) + ' phút'; };

  // chan ghi du lieu khi het han (van xem / sao luu duoc)
  const apiGoc = CUC_BO.api;
  CUC_BO.api = async function (duong, cach = 'GET', than) {
    if (cach !== 'GET' && TT.khoa) throw new Error('Đã hết hạn dùng thử — nhập key để ghi tiếp.');
    return apiGoc(duong, cach, than);
  };

  // ---------- giao dien ----------
  const css = document.createElement('style');
  css.textContent = `
  #bq_dai{max-width:1150px;margin:10px auto 0;padding:9px 12px;border-radius:12px;font-size:15px;display:flex;gap:8px;align-items:center;background:#ffe6c7;color:#6b3300}
  #bq_dai span{flex:1}#bq_dai button{min-height:38px;font-size:14px;padding:5px 10px;background:#c25e00;color:#fff;font-weight:700}
  #bq_khoa{position:fixed;inset:0;z-index:300;background:#0f4c45;color:#fff;overflow:auto;-webkit-overflow-scrolling:touch;padding:max(20px,env(safe-area-inset-top)) 16px max(20px,env(safe-area-inset-bottom))}
  #bq_khoa .k{max-width:480px;margin:0 auto}
  #bq_khoa h2{margin:6px 0 6px;font-size:24px}
  .bq_the{background:#fff;color:#1b2421;border-radius:14px;padding:14px;margin:12px 0}
  .bq_may{font:700 24px/1.2 ui-monospace,Consolas,monospace;letter-spacing:1px;text-align:center;padding:10px;background:#eef3f1;border-radius:10px;margin:6px 0 8px;user-select:all;-webkit-user-select:all}
  .bq_the textarea{font:600 16px/1.35 ui-monospace,Consolas,monospace;min-height:110px;text-transform:uppercase}
  .bq_kq{margin-top:8px;font-weight:600}.bq_kq.loi{color:#b3261e}.bq_kq.ok{color:#1b7f3b}`;
  document.head.appendChild(css);

  function htmlKichHoat(tieuDe, chu) {
    return `<div class="bq_the"><div style="font-size:15px;color:#5f6d68">${chu}</div>
      <div style="margin-top:10px;font-weight:700">Mã máy của điện thoại này</div>
      <div class="bq_may" id="bq_may">${LIC.ma_may}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button id="bq_chep">📋 Chép mã máy</button><a id="bq_zalo" href="https://zalo.me/${ZALO.replace(/\s/g, '')}" target="_blank" rel="noopener" style="display:flex;align-items:center;justify-content:center;border-radius:10px;background:#0068ff;color:#fff;font-weight:700;text-decoration:none;min-height:46px">💬 Zalo mua key</a></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">${GIA.map(([t, g]) => `<div style="border:2px solid #d9e2df;border-radius:10px;padding:8px;text-align:center"><div style="font-size:14px;color:#5f6d68">Key ${t}</div><div style="font-size:19px;font-weight:800;color:#0f4c45">${g}</div></div>`).join('')}</div>
      <div style="font-size:14px;color:#5f6d68;margin-top:8px">Gửi mã máy qua Zalo / gọi <a href="tel:${ZALO.replace(/\s/g, '')}"><b>${ZALO}</b></a> để nhận key.</div></div>
      <div class="bq_the"><label style="font-weight:700;display:block;margin-bottom:6px">Nhập key</label>
      <textarea id="bq_key" placeholder="BH-XXXXX-XXXXX-..." autocomplete="off" autocapitalize="characters" spellcheck="false"></textarea>
      <button class="chinh" id="bq_kh" style="width:100%;margin-top:8px;min-height:54px">🔑 Kích hoạt</button><div class="bq_kq" id="bq_kq"></div></div>`;
  }
  function ganKichHoat(sauKhiXong) {
    document.getElementById('bq_chep').onclick = async () => {
      try { await navigator.clipboard.writeText(LIC.ma_may); thongBao('Đã chép mã máy'); }
      catch (e) { const r = document.createRange(); r.selectNodeContents(document.getElementById('bq_may')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); thongBao('Bấm giữ để chép'); }
    };
    document.getElementById('bq_kh').onclick = async () => {
      const kq = document.getElementById('bq_kq'), key = document.getElementById('bq_key').value.trim();
      kq.className = 'bq_kq'; kq.textContent = 'Đang kiểm tra…';
      try {
        const k = await docKey(key);
        if (k.may !== LIC.ma_may.replace(/-/g, '')) throw new Error('Key này làm cho máy khác (mã máy không khớp).');
        if (k.het && k.het < Date.now() / 1000) throw new Error('Key đã hết hạn ngày ' + ngay(k.het) + '.');
        LIC.key = key.toUpperCase(); await luuLic(); await kiem();
        kq.className = 'bq_kq ok'; kq.textContent = '✅ Đã kích hoạt — ' + (k.het ? 'dùng đến ' + ngay(k.het) : 'vĩnh viễn');
        setTimeout(sauKhiXong, 900);
      } catch (e) { kq.className = 'bq_kq loi'; kq.textContent = '⚠ ' + e.message; }
    };
  }
  function thongBao(chu) { if (typeof bao === 'function') bao(chu); }

  function veKhoa() {
    let n = document.getElementById('bq_khoa');
    if (!TT.khoa) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement('div'); n.id = 'bq_khoa'; document.body.appendChild(n); }
    n.innerHTML = `<div class="k"><h2>QUẢN LÝ BÁN HÀNG</h2><div style="opacity:.85">Sổ kho · thu chi · công nợ trên điện thoại</div>
      ${htmlKichHoat('', '⏰ ' + TT.chu + ' Dữ liệu của bạn vẫn còn nguyên trong máy, nhập key là dùng tiếp.')}
      <button id="bq_sl" style="width:100%;background:#1e6b62;color:#fff">💾 Sao lưu dữ liệu ra file</button></div>`;
    ganKichHoat(() => { veKhoa(); veDai(); });
    document.getElementById('bq_sl').onclick = () => CUC_BO.saoLuu().catch(e => alert(e.message));
  }
  function veDai() {
    let n = document.getElementById('bq_dai');
    const canh = TT.kieu === 'key' && TT.het && TT.het - Date.now() / 1000 < 7 * 86400;
    if (TT.khoa || !(TT.kieu === 'thu' || canh)) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement('div'); n.id = 'bq_dai'; const m = document.getElementById('dai_bao'); m.parentNode.insertBefore(n, m); }
    n.innerHTML = TT.kieu === 'thu'
      ? `<span>⏳ <b>DÙNG THỬ</b> còn ${conLai(TT.con)}${TT.loiKey ? ' · ' + TT.loiKey : ''}</span><button id="bq_mo">🔑 Nhập key</button>`
      : `<span>🔑 Key hết hạn ngày ${ngay(TT.het)} — gia hạn để dùng tiếp</span><button id="bq_mo">Gia hạn</button>`;
    document.getElementById('bq_mo').onclick = moHopKey;
  }
  function moHopKey() {
    const chu = TT.kieu === 'key' ? `Đã kích hoạt (${TT.goi}) — ${TT.het ? 'dùng đến <b>' + ngay(TT.het) + '</b>' : '<b>vĩnh viễn</b>'}. Nhập key mới để gia hạn.`
      : TT.kieu === 'thu' ? `Đang dùng thử, còn <b>${conLai(TT.con)}</b>.` : TT.chu || '';
    moHop('🔑 Bản quyền', htmlKichHoat('', chu), () => ganKichHoat(() => { dongHop(); veDai(); veKhoa(); }));
  }
  async function capNhat() { await kiem(); veKhoa(); veDai(); }

  const khoiPhucGoc = CUC_BO.khoiPhuc;  // khoi phuc xong: lay lai moc dung thu som nhat roi kiem lai
  CUC_BO.khoiPhuc = async function (chu) { const r = await khoiPhucGoc(chu); await docLic(); await capNhat(); return r; };
  CUC_BO.moHopKey = moHopKey;
  CUC_BO.banQuyen = () => TT;
  CUC_BO.sanSangBQ = (async () => {
    await docLic();
    await kiem();
    const chay = () => { veKhoa(); veDai(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', chay); else chay();
    setInterval(capNhat, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') capNhat(); });
  })();
  CUC_BO.thuKey = docKey;  // de thu nghiem
})();
