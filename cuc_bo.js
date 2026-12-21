// Ban DIEN THOAI: khong can may chu. Moi du lieu luu ngay trong dien thoai (IndexedDB).
// Gia lap dung cac duong /api/... cua server.py de giao dien index.html dung chung 1 ma.
// Logic tinh cong no giong het server.py (tinh_toan): khoan tra gan dong truoc, con lai tra dong cu nhat truoc.
(function () {
  'use strict';
  const TEN_DB = 'quan_ly_ban_hang', KHO = 'kv';
  let DB = null;

  function dbRong() {
    return {hang: [], doi_tac: [], giao_dich: [], thanh_toan: [], chi_phi: [], so: {hang: 0, doi_tac: 0, giao_dich: 0, thanh_toan: 0, chi_phi: 0}, phien: 1, sao_luu_luc: ''};
  }

  // ---------- luu tru IndexedDB (du phong localStorage) ----------
  // IndexedDB tren mot so may (Safari iPhone, trinh duyet loi) mo bi TREO khong bao loi
  // -> cho toi da 3 giay roi dung localStorage, lan mo app sau thu lai.
  let HUA_IDB = null;
  function moIDB() {
    if (HUA_IDB) return HUA_IDB;
    HUA_IDB = new Promise((ok, loi) => {
      if (!window.indexedDB) return loi(new Error('khong co IndexedDB'));
      const hen = setTimeout(() => loi(new Error('IndexedDB treo')), 3000);
      let r;
      try { r = indexedDB.open(TEN_DB, 1); } catch (e) { clearTimeout(hen); return loi(e); }
      r.onupgradeneeded = () => r.result.createObjectStore(KHO);
      r.onsuccess = () => { clearTimeout(hen); ok(r.result); };
      r.onerror = () => { clearTimeout(hen); loi(r.error); };
    });
    HUA_IDB.catch(() => {});  // loi / treo: giu nguyen ket qua loi cho ca phien nay, khong cho 3 giay lan nua
    return HUA_IDB;
  }
  // doc / ghi 1 khoa bat ky (ban_quyen.js dung khoa 'lic')
  async function kvDoc(k) {
    try {
      const db = await moIDB();
      return await new Promise((ok, loi) => { const r = db.transaction(KHO, 'readonly').objectStore(KHO).get(k); r.onsuccess = () => ok(r.result ?? null); r.onerror = () => loi(r.error); });
    } catch (e) { return null; }
  }
  async function kvGhi(k, v) {
    try {
      const db = await moIDB();
      await new Promise((ok, loi) => { const t = db.transaction(KHO, 'readwrite'); t.objectStore(KHO).put(v, k); t.oncomplete = ok; t.onerror = () => loi(t.error); });
    } catch (e) {}
  }
  async function docLuu() {
    // doc ca IndexedDB lan ban du phong localStorage, lay ban MOI hon (phien lon hon) -> khong mat du lieu khi IndexedDB luc duoc luc khong
    let a = null, b = null;
    try {
      const db = await moIDB();
      a = await new Promise((ok, loi) => {
        const r = db.transaction(KHO, 'readonly').objectStore(KHO).get('db');
        r.onsuccess = () => ok(r.result || null);
        r.onerror = () => loi(r.error);
      });
    } catch (e) {}
    try { const s = localStorage.getItem('qlbh_db'); b = s ? JSON.parse(s) : null; } catch (e) {}
    if (a && b) return (b.phien || 0) > (a.phien || 0) ? b : a;
    return a || b;
  }
  async function ghiLuu() {
    const ban = JSON.parse(JSON.stringify(DB));
    try {
      const db = await moIDB();
      await new Promise((ok, loi) => {
        const t = db.transaction(KHO, 'readwrite');
        t.objectStore(KHO).put(ban, 'db');
        t.oncomplete = ok; t.onerror = () => loi(t.error);
      });
      try { localStorage.removeItem('qlbh_db'); } catch (e2) {}  // IndexedDB da co ban moi nhat
    } catch (e) {
      try { localStorage.setItem('qlbh_db', JSON.stringify(ban)); } catch (e2) { throw new Error('Không lưu được vào điện thoại (bộ nhớ đầy?)'); }
    }
  }
  const sanSang = (async () => {
    DB = (await docLuu()) || dbRong();
    if (!Array.isArray(DB.chi_phi)) DB.chi_phi = [];  // so cu (truoc 21/12) chua co chi phi
    if (navigator.storage && navigator.storage.persist) { try { await navigator.storage.persist(); } catch (e) {} }
  })();

  // ---------- tien ich giong server.py ----------
  const bo_dau = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const chuan = s => String(s || '').trim().replace(/\s+/g, ' ');
  const khoaTen = s => bo_dau(chuan(s));
  const pad = n => String(n).padStart(2, '0');
  function bayGio() { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function homNay() { return bayGio().slice(0, 10); }
  function Loi(chu) { return new Error(chu); }
  const tron2 = x => Math.round(x * 100) / 100;
  function so(x, ten) { const v = Number(x || 0); if (isNaN(v)) throw Loi('Sai ' + ten); if (v < 0) throw Loi(ten[0].toUpperCase() + ten.slice(1) + ' không được âm'); return v; }
  function kiemNgay(n) { if (!/^\d{4}-\d{2}-\d{2}$/.test(n || '')) throw Loi('Sai ngày'); return n; }
  function moiId(bang) { DB.so[bang] = (DB.so[bang] || 0) + 1; return DB.so[bang]; }
  const timId = (bang, id) => DB[bang].find(x => x.id === id);

  function timDoiTac(ten, tao = true) {
    ten = chuan(ten);
    if (!ten) throw Loi('Chưa nhập tên khách / nhà cung cấp');
    const k = khoaTen(ten);
    const c = DB.doi_tac.find(d => khoaTen(d.ten) === k);
    if (c) return c.id;
    if (!tao) throw Loi('Không thấy người này');
    const id = moiId('doi_tac');
    DB.doi_tac.push({id, ten, sdt: '', ghi_chu: ''});
    return id;
  }
  function timHang(ten, dv) {
    ten = chuan(ten);
    if (!ten) throw Loi('Chưa nhập tên hàng');
    const k = khoaTen(ten);
    const c = DB.hang.find(h => khoaTen(h.ten) === k);
    if (c) return c.id;
    const id = moiId('hang');
    DB.hang.push({id, ten, don_vi: dv || 'kg', so_luong: 0, gia_ban: 0, gia_nhap: 0, ghi_chu: ''});
    return id;
  }
  // ma vach (21/12): hang cu chua co truong nay = ''
  const baoHet = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);
  const chuanMa = m => String(m || '').replace(/\s+/g, '');
  const trungMa = (ma, boId) => ma ? DB.hang.find(h => h.ma_vach === ma && h.id !== boId) : null;
  function ganMaVach(h, ma) { ma = chuanMa(ma); if (ma && h && !h.ma_vach && !trungMa(ma, h.id)) h.ma_vach = ma; }
  function capNhatKho(hid, kieu, sl, chieu = 1) {
    const h = hid && timId('hang', hid);
    if (h) h.so_luong = Math.round((h.so_luong + (kieu === 'ban' ? -1 : 1) * sl * chieu) * 1000) / 1000;
  }
  function conNo(dtid, kieuTT) {
    const ben = kieuTT === 'thu' ? 'ban' : 'nhap';
    const tong = DB.giao_dich.filter(g => g.doi_tac_id === dtid && g.kieu === ben).reduce((a, g) => a + g.thanh_tien, 0);
    const tra = DB.thanh_toan.filter(t => t.doi_tac_id === dtid && t.kieu === kieuTT).reduce((a, t) => a + t.so_tien, 0);
    return tron2(tong - tra);
  }
  const sx = (a, b) => (a.ngay < b.ngay ? -1 : a.ngay > b.ngay ? 1 : (a.gio || '') < (b.gio || '') ? -1 : (a.gio || '') > (b.gio || '') ? 1 : a.id - b.id);

  function tinhToan() {
    const C = x => JSON.parse(JSON.stringify(x));
    const hang = C(DB.hang).sort((a, b) => a.ten.localeCompare(b.ten, 'vi'));
    const dt = {};
    C(DB.doi_tac).forEach(d => { dt[d.id] = Object.assign(d, {tong_ban: 0, da_thu: 0, khach_no: 0, tong_nhap: 0, da_tra: 0, minh_no: 0, lan_cuoi: ''}); });
    const gd = C(DB.giao_dich).sort(sx), tt = C(DB.thanh_toan).sort(sx);
    const nhom = {};
    const lay = (id, ben) => (nhom[id + '|' + ben] = nhom[id + '|' + ben] || {id, ben, gd: [], tt: []});
    gd.forEach(g => { g.da_tra = 0; g.ten_dt = (dt[g.doi_tac_id] || {}).ten || '?'; lay(g.doi_tac_id, g.kieu).gd.push(g); });
    tt.forEach(t => { t.ten_dt = (dt[t.doi_tac_id] || {}).ten || '?'; lay(t.doi_tac_id, t.kieu === 'thu' ? 'ban' : 'nhap').tt.push(t); });
    Object.values(nhom).forEach(n => {
      const theoId = {}; n.gd.forEach(g => theoId[g.id] = g);
      let conLai = 0;
      n.tt.forEach(t => {
        const g = theoId[t.giao_dich_id];
        if (g) { const gan = Math.min(t.so_tien, Math.max(0, g.thanh_tien - g.da_tra)); g.da_tra += gan; conLai += t.so_tien - gan; }
        else conLai += t.so_tien;
      });
      n.gd.forEach(g => { const gan = Math.min(Math.max(0, g.thanh_tien - g.da_tra), conLai); g.da_tra += gan; conLai -= gan; });
      n.gd.forEach(g => { g.con_no = tron2(g.thanh_tien - g.da_tra); });
      const sk = n.gd.map(g => [g.ngay, g.gio || '', 0, g.id, g.thanh_tien, null]).concat(n.tt.map(t => [t.ngay, t.gio || '', 1, t.id, -t.so_tien, t]));
      sk.sort((a, b) => { for (let i = 0; i < 4; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; });
      let du = 0; sk.forEach(e => { du += e[4]; if (e[5]) e[5].con_no_sau = tron2(du); });
      const tong = n.gd.reduce((a, g) => a + g.thanh_tien, 0), tra = n.tt.reduce((a, t) => a + t.so_tien, 0);
      const d = dt[n.id]; if (!d) return;
      if (n.ben === 'ban') { d.tong_ban = tong; d.da_thu = tra; d.khach_no = tron2(tong - tra); }
      else { d.tong_nhap = tong; d.da_tra = tra; d.minh_no = tron2(tong - tra); }
      const moc = n.gd.map(g => g.ngay).concat(n.tt.map(t => t.ngay)).sort().pop() || '';
      if (moc > d.lan_cuoi) d.lan_cuoi = moc;
    });
    return {phien: DB.phien, hom_nay: homNay(), hang, doi_tac: Object.values(dt).sort((a, b) => khoaTen(a.ten).localeCompare(khoaTen(b.ten))),
            giao_dich: gd, thanh_toan: tt, chi_phi: (DB.chi_phi || []).slice().sort((a, b) => a.ngay < b.ngay ? -1 : a.ngay > b.ngay ? 1 : a.id - b.id), sao_luu_luc: DB.sao_luu_luc || '', cuc_bo: true};
  }

  function kiemGD(b) {
    if (b.kieu !== 'ban' && b.kieu !== 'nhap') throw Loi('Chọn Bán ra hoặc Nhập vào');
    kiemNgay(b.ngay);
    const sl = so(b.so_luong, 'số lượng'); let dg = so(b.don_gia, 'đơn giá'), tt = so(b.thanh_tien, 'thành tiền');
    if (tt === 0 && sl && dg) tt = Math.round(sl * dg);
    if (dg === 0 && sl && tt) dg = tron2(tt / sl);
    if (tt <= 0) throw Loi('Chưa có thành tiền (nhập đơn giá hoặc thành tiền)');
    return [sl, dg, tt];
  }
  const tenHang = hid => timId('hang', hid).ten;

  // ---------- cac duong /api ----------
  const DUONG = [
    ['GET', /^\/api\/state$/, () => tinhToan()],
    ['GET', /^\/api\/phien$/, () => ({phien: DB.phien})],
    ['POST', /^\/api\/giao_dich$/, (m, b) => {
      const [sl, dg, tt] = kiemGD(b); const tra = so(b.tra_ngay, 'số tiền trả');
      const dtid = timDoiTac(b.doi_tac), hid = timHang(b.ten_hang, b.don_vi);
      const h = timId('hang', hid), dv = chuan(b.don_vi) || h.don_vi;
      const id = moiId('giao_dich');
      DB.giao_dich.push({id, ngay: b.ngay, gio: b.gio || '', doi_tac_id: dtid, kieu: b.kieu, hang_id: hid, ten_hang: h.ten, don_vi: dv,
                         so_luong: sl, don_gia: dg, thanh_tien: tt, ghi_chu: chuan(b.ghi_chu), tao_luc: bayGio()});
      capNhatKho(hid, b.kieu, sl);
      ganMaVach(h, b.ma_vach);
      if (dg) h[b.kieu === 'ban' ? 'gia_ban' : 'gia_nhap'] = dg;
      if (tra > 0) DB.thanh_toan.push({id: moiId('thanh_toan'), ngay: b.ngay, gio: b.gio || '', doi_tac_id: dtid, kieu: b.kieu === 'ban' ? 'thu' : 'tra',
                                       so_tien: Math.min(tra, tt), giao_dich_id: id, ghi_chu: 'Trả luôn lúc ghi', tao_luc: bayGio()});
      return {ok: true, id, con_no: conNo(dtid, b.kieu === 'ban' ? 'thu' : 'tra'), _ghi: true};
    }],
    ['PUT', /^\/api\/giao_dich\/(\d+)$/, (m, b) => {
      const [sl, dg, tt] = kiemGD(b); const g = timId('giao_dich', +m[1]);
      if (!g) throw Loi('Không thấy dòng này');
      capNhatKho(g.hang_id, g.kieu, g.so_luong, -1);
      const dtid = timDoiTac(b.doi_tac), hid = timHang(b.ten_hang, b.don_vi);
      Object.assign(g, {ngay: b.ngay, gio: b.gio || '', doi_tac_id: dtid, kieu: b.kieu, hang_id: hid, ten_hang: tenHang(hid),
                        don_vi: chuan(b.don_vi) || 'kg', so_luong: sl, don_gia: dg, thanh_tien: tt, ghi_chu: chuan(b.ghi_chu)});
      capNhatKho(hid, b.kieu, sl);
      DB.thanh_toan.forEach(t => { if (t.giao_dich_id === g.id) { t.doi_tac_id = dtid; t.kieu = b.kieu === 'ban' ? 'thu' : 'tra'; } });
      return {ok: true, _ghi: true};
    }],
    ['DELETE', /^\/api\/giao_dich\/(\d+)$/, m => {
      const g = timId('giao_dich', +m[1]); if (!g) throw Loi('Không thấy dòng này');
      capNhatKho(g.hang_id, g.kieu, g.so_luong, -1);
      DB.thanh_toan = DB.thanh_toan.filter(t => !(t.giao_dich_id === g.id && t.ghi_chu === 'Trả luôn lúc ghi'));
      DB.thanh_toan.forEach(t => { if (t.giao_dich_id === g.id) t.giao_dich_id = null; });
      DB.giao_dich = DB.giao_dich.filter(x => x !== g);
      return {ok: true, _ghi: true};
    }],
    ['POST', /^\/api\/thanh_toan$/, (m, b) => {
      if (b.kieu !== 'thu' && b.kieu !== 'tra') throw Loi('Sai loại thanh toán');
      const tien = so(b.so_tien, 'số tiền'); if (tien <= 0) throw Loi('Chưa nhập số tiền');
      kiemNgay(b.ngay);
      const dtid = timDoiTac(b.doi_tac, false), truoc = conNo(dtid, b.kieu);
      DB.thanh_toan.push({id: moiId('thanh_toan'), ngay: b.ngay, gio: b.gio || '', doi_tac_id: dtid, kieu: b.kieu, so_tien: tien,
                          giao_dich_id: b.giao_dich_id || null, ghi_chu: chuan(b.ghi_chu), tao_luc: bayGio()});
      return {ok: true, no_truoc: truoc, con_no: conNo(dtid, b.kieu), _ghi: true};
    }],
    ['POST', /^\/api\/chi_phi$/, (m, b) => {
      const nd = chuan(b.noi_dung); if (!nd) throw Loi('Chưa nhập nội dung chi phí');
      const tien = so(b.so_tien, 'số tiền'); if (!(tien > 0)) throw Loi('Nhập số tiền');
      kiemNgay(b.ngay);
      if (!Array.isArray(DB.chi_phi)) DB.chi_phi = [];
      const id = moiId('chi_phi');
      DB.chi_phi.push({id, ngay: b.ngay, noi_dung: nd, so_tien: tien, tao_luc: bayGio()});
      return {ok: true, id, _ghi: true};
    }],
    ['DELETE', /^\/api\/chi_phi\/(\d+)$/, m => { DB.chi_phi = (DB.chi_phi || []).filter(c => c.id !== +m[1]); return {ok: true, _ghi: true}; }],
    ['DELETE', /^\/api\/thanh_toan\/(\d+)$/, m => { DB.thanh_toan = DB.thanh_toan.filter(t => t.id !== +m[1]); return {ok: true, _ghi: true}; }],
    ['POST', /^\/api\/hang$/, (m, b) => {
      const ten = chuan(b.ten); if (!ten) throw Loi('Chưa nhập tên hàng');
      if (DB.hang.some(h => khoaTen(h.ten) === khoaTen(ten))) throw Loi(`Kho đã có '${ten}'`);
      const ma = chuanMa(b.ma_vach), tr = trungMa(ma); if (tr) throw Loi(`Mã vạch này đã gắn cho '${tr.ten}'`);
      const id = moiId('hang');
      DB.hang.push({id, ten, don_vi: chuan(b.don_vi) || 'kg', so_luong: Number(b.so_luong || 0), gia_ban: so(b.gia_ban, 'giá'), gia_nhap: so(b.gia_nhap, 'giá'), ghi_chu: chuan(b.ghi_chu), ma_vach: ma, bao_het: baoHet(b.bao_het)});
      return {ok: true, id, _ghi: true};
    }],
    ['PUT', /^\/api\/hang\/(\d+)$/, (m, b) => {
      const ten = chuan(b.ten); if (!ten) throw Loi('Chưa nhập tên hàng');
      if (DB.hang.some(h => khoaTen(h.ten) === khoaTen(ten) && h.id !== +m[1])) throw Loi(`Kho đã có '${ten}'`);
      const h = timId('hang', +m[1]); if (!h) throw Loi('Không thấy hàng này');
      const ma = chuanMa(b.ma_vach), tr = trungMa(ma, h.id); if (tr) throw Loi(`Mã vạch này đã gắn cho '${tr.ten}'`);
      Object.assign(h, {ten, don_vi: chuan(b.don_vi) || 'kg', so_luong: Number(b.so_luong || 0), gia_ban: so(b.gia_ban, 'giá'), gia_nhap: so(b.gia_nhap, 'giá'), ghi_chu: chuan(b.ghi_chu), ma_vach: ma, bao_het: baoHet(b.bao_het)});
      return {ok: true, _ghi: true};
    }],
    ['DELETE', /^\/api\/hang\/(\d+)$/, m => {
      DB.giao_dich.forEach(g => { if (g.hang_id === +m[1]) g.hang_id = null; });
      DB.hang = DB.hang.filter(h => h.id !== +m[1]);
      return {ok: true, _ghi: true};
    }],
    ['PUT', /^\/api\/doi_tac\/(\d+)$/, (m, b) => {
      const ten = chuan(b.ten); if (!ten) throw Loi('Chưa nhập tên');
      const trung = DB.doi_tac.find(d => khoaTen(d.ten) === khoaTen(ten) && d.id !== +m[1]);
      if (trung) throw Loi(`Đã có người tên '${trung.ten}'`);
      const d = timId('doi_tac', +m[1]); if (!d) throw Loi('Không thấy người này');
      Object.assign(d, {ten, sdt: chuan(b.sdt), ghi_chu: chuan(b.ghi_chu)});
      return {ok: true, _ghi: true};
    }],
    ['DELETE', /^\/api\/doi_tac\/(\d+)$/, m => {
      const id = +m[1];
      if (DB.giao_dich.some(g => g.doi_tac_id === id) || DB.thanh_toan.some(t => t.doi_tac_id === id)) throw Loi('Người này còn dòng trong bảng kê, xoá các dòng đó trước');
      DB.doi_tac = DB.doi_tac.filter(d => d.id !== id);
      return {ok: true, _ghi: true};
    }],
  ];

  let hangDoi = Promise.resolve();  // chay lan luot tung lenh ghi
  async function api(duong, cach = 'GET', than) {
    await sanSang;
    const p = hangDoi.then(async () => {
      const truoc = JSON.stringify(DB);
      for (const [c, re, fn] of DUONG) {
        const m = c === cach && duong.split('?')[0].match(re);
        if (!m) continue;
        try {
          const kq = fn(m, JSON.parse(JSON.stringify(than || {})));
          if (kq && kq._ghi) { delete kq._ghi; DB.phien++; await ghiLuu(); }
          return kq;
        } catch (e) { DB = JSON.parse(truoc); throw e; }  // loi giua chung -> tra lai nhu cu
      }
      throw Loi('Không có chức năng ' + duong);
    });
    hangDoi = p.catch(() => {});
    return p;
  }

  // ---------- xuat Excel, sao luu, khoi phuc ----------
  async function guiFile(ten, noiDung, kieu) {
    const blob = new Blob([noiDung], {type: kieu});
    try {
      const f = new File([blob], ten, {type: kieu});
      if (navigator.canShare && navigator.canShare({files: [f]})) { await navigator.share({files: [f], title: ten}); return 'chia_se'; }
    } catch (e) { if (e && e.name === 'AbortError') return 'huy'; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = ten;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return 'tai';
  }
  async function xuatCSV(tu, den) {
    const d = await api('/api/state');
    const n = x => (typeof x === 'number' ? Math.round(x * 100) / 100 : x);
    const o = v => { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const dong = [['Ngày', 'Giờ', 'Loại', 'Khách / Nhà cung cấp', 'Hàng', 'Số lượng', 'Đơn vị', 'Đơn giá', 'Thành tiền', 'Đã trả', 'Còn nợ', 'Ghi chú']];
    d.giao_dich.filter(g => g.ngay >= tu && g.ngay <= den).forEach(g => dong.push([g.ngay, g.gio, g.kieu === 'ban' ? 'Bán ra (thu)' : 'Nhập vào (chi)', g.ten_dt, g.ten_hang, n(g.so_luong), g.don_vi, n(g.don_gia), n(g.thanh_tien), n(g.da_tra), n(g.con_no), g.ghi_chu]));
    d.thanh_toan.filter(t => !t.giao_dich_id && t.ngay >= tu && t.ngay <= den).forEach(t => dong.push([t.ngay, t.gio, t.kieu === 'thu' ? 'Khách trả tiền' : 'Mình trả tiền', t.ten_dt, '', '', '', '', n(t.so_tien), '', n(t.con_no_sau), t.ghi_chu]));
    const ten = ('bang_ke_' + tu + '_' + den + '.csv').replace('0000-00-00', 'dau').replace('9999-99-99', 'nay');
    return guiFile(ten, '﻿' + dong.map(r => r.map(o).join(',')).join('\r\n'), 'text/csv');
  }
  async function saoLuu() {
    await sanSang;
    const luc = bayGio();
    const kq = await guiFile('sao_luu_ban_hang_' + luc.slice(0, 10) + '.json', JSON.stringify({app: 'QUAN_LY_BAN_HANG', phien_ban: 1, luc, db: DB}), 'application/json');
    if (kq !== 'huy') { DB.sao_luu_luc = luc; await ghiLuu(); }
    return kq;
  }
  async function khoiPhuc(chu) {
    let j;
    try { j = JSON.parse(chu); } catch (e) { throw Loi('File không đúng (không phải file sao lưu)'); }
    const d = j && j.db;
    if (!j || j.app !== 'QUAN_LY_BAN_HANG' || !d || !Array.isArray(d.giao_dich) || !Array.isArray(d.hang)) throw Loi('File không phải file sao lưu của QUẢN LÝ BÁN HÀNG');
    await sanSang;
    const cu = DB;
    DB = Object.assign(dbRong(), d);
    DB.phien = (cu.phien || 1) + 1;
    const moc = [cu.dt, d.dt].filter(x => x > 0);  // moc bat dau dung thu: lay som nhat (khong lach dung thu bang xoa + khoi phuc)
    DB.dt = moc.length ? Math.min(...moc) : undefined;
    await ghiLuu();
    return {luc: j.luc, so_dong: d.giao_dich.length};
  }

  async function mocDungThu(ts) {  // doc / dat moc dung thu luu kem du lieu (di theo file sao luu)
    await sanSang;
    if (ts && (!DB.dt || ts < DB.dt)) { DB.dt = ts; await ghiLuu(); }
    return DB.dt || 0;
  }

  window.CUC_BO = {api, xuatCSV, guiFile, saoLuu, khoiPhuc, kvDoc, kvGhi, mocDungThu};
})();
