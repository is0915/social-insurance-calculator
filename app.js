/**
 * 社保缴纳计算器 - 核心逻辑
 * 纯前端应用，数据存储在 localStorage
 */

// ========== 常量 ==========
const DATA_KEY = 'si_calc_data_v6';
const AUTH_KEY = 'si_calc_auth_v3';
const RESET_PASS = 'xuepeipei';
const ADMIN_INIT_PASS = 'admin';

const DEFAULT_RATES = {
  company: { pension: 16, medical: 8.6, injury: 0.48, unemployment: 0.5 },
  personal: { pension: 8, medical: 1, unemployment: 0.5 }
};

const DEFAULT_THRESHOLD = 40;
const DEFAULT_MIN_BASE = 5060;

const JOB_LEVELS = [
  { id: '60', label: '一线人员', ratio: 0.60, nextLevelId: '100' },
  { id: '100', label: '33级以下教师/行政人员', ratio: 1.00, nextLevelId: '150' },
  { id: '150', label: '33-40级教师/主任/副主任/经理/高级经理', ratio: 1.50, nextLevelId: '200' },
  { id: '200', label: '41-50级教师/校长/副校长/部长/副部长/总监', ratio: 2.00, nextLevelId: '300' },
  { id: '300', label: '总裁/金牌教练(含助理金牌教练)/特批人员', ratio: 3.00, nextLevelId: null },
  { id: 'EDU', label: '事业养老保险参缴人员', ratio: null, nextLevelId: null }
];

const INIT_COMPANIES = [
  { id: 1, name: '浙江省诸暨市海亮小学', base: 7437 },
  { id: 2, name: '浙江省诸暨市海亮高级中学', base: 8433 },
  { id: 3, name: '浙江海亮智慧服务有限公司', base: 8433 },
  { id: 4, name: '诸暨海亮医院有限公司', base: 8433 },
  { id: 5, name: '绍兴市海亮四海国际旅行社有限公司', base: 7437 },
  { id: 6, name: '诸暨念心湖酒店有限公司', base: 8433 },
  { id: 7, name: '康城电子科技（诸暨）有限公司', base: 8433 },
  { id: 8, name: '浙江海亮康铭后勤服务有限公司', base: 8433 },
  { id: 9, name: '诸暨智晨教育科技有限公司', base: 8433 },
  { id: 10, name: '诸暨市优智翰乐教育科技有限公司', base: 8310 },
  { id: 11, name: '诸暨市越人校外托管服务有限公司', base: 8020 },
  { id: 12, name: '浙江海亮智汇后勤管理集团有限公司', base: 8433 },
  { id: 13, name: '浙江海亮教育发展有限公司', base: 8433 },
  { id: 14, name: '杭州幻码临亚教育科技有限公司', base: 8433 },
  { id: 15, name: '诸暨市暨阳街道星朗德幼儿园有限公司', base: 8433 }
];

const BEDIT_FIELDS = [
  { key: 'base', label: '社平基数（元/月）', type: 'number' },
  { key: 'minBase', label: '最低基数（元/月）', type: 'number' },
  { key: 'threshold', label: '夯实率阈值（%）', type: 'number' },
  { key: 'cp', label: '单位养老费率（%）', type: 'number' },
  { key: 'cm', label: '单位医疗费率（%）', type: 'number' },
  { key: 'ci', label: '工伤费率（%）', type: 'number' },
  { key: 'cu', label: '单位失业费率（%）', type: 'number' },
  { key: 'pp', label: '个人养老费率（%）', type: 'number' },
  { key: 'pm', label: '个人医疗费率（%）', type: 'number' },
  { key: 'pu', label: '个人失业费率（%）', type: 'number' }
];

// ========== 工具函数 ==========
function r2(n) { return Math.round(n * 100) / 100; }
function ceilInt(n) { return Math.ceil(n); } // 向上取整（用于基数计算）
function f(n) { return Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function f_int(n) { return Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 }); }
function pct(n) { return (n * 100).toFixed(1) + '%'; }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

let toastTimer = null;
function toast(msg, type) {
  type = type || 's';
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast ' + type + ' show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.className = 'toast'; }, 2500);
}

// ========== 数据层 ==========
let DATA = null;

function defaultCompanyRates() {
  return {
    company: {
      pension: DEFAULT_RATES.company.pension,
      medical: DEFAULT_RATES.company.medical,
      injury: DEFAULT_RATES.company.injury,
      unemployment: DEFAULT_RATES.company.unemployment
    },
    personal: {
      pension: DEFAULT_RATES.personal.pension,
      medical: DEFAULT_RATES.personal.medical,
      unemployment: DEFAULT_RATES.personal.unemployment
    }
  };
}

function initData() {
  return {
    companies: INIT_COMPANIES.map(function (c) {
      return {
        id: c.id,
        name: c.name,
        base: c.base,
        minBase: null,
        threshold: null,
        rates: defaultCompanyRates()
      };
    }),
    jobLevels: JOB_LEVELS.map(function (j) { return Object.assign({}, j); }),
    settings: {
      minBase: DEFAULT_MIN_BASE,
      threshold: DEFAULT_THRESHOLD,
      password: ADMIN_INIT_PASS
    },
    nextId: 16,
    operationLogs: [],
    nextLogId: 1
  };
}

function loadData() {
  var raw = localStorage.getItem(DATA_KEY);
  if (raw) {
    try { DATA = JSON.parse(raw); } catch (e) { DATA = initData(); }
    if (!DATA.nextId) DATA.nextId = Math.max.apply(null, DATA.companies.map(function (c) { return c.id; })) + 1;
    if (!DATA.jobLevels) DATA.jobLevels = JOB_LEVELS.map(function (j) { return Object.assign({}, j); });
    if (!DATA.operationLogs) DATA.operationLogs = [];
    if (!DATA.nextLogId) DATA.nextLogId = DATA.operationLogs.length > 0 ? DATA.operationLogs[DATA.operationLogs.length - 1].id + 1 : 1;
  } else {
    DATA = initData();
  }
  saveData();
}

function saveData() {
  localStorage.setItem(DATA_KEY, JSON.stringify(DATA));
}

function loadAuth() {
  var raw = localStorage.getItem(AUTH_KEY);
  if (raw) {
    try { return JSON.parse(raw); } catch (e) { return { password: ADMIN_INIT_PASS }; }
  }
  return { password: ADMIN_INIT_PASS };
}

function saveAuth(auth) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
}

// ========== 登录 ==========
var isAdmin = false;
var isLoginResetMode = false;

function showLoginOverlay() {
  document.getElementById('loginOverlay').classList.add('open');
  document.getElementById('loginPass').value = '';
  document.getElementById('loginError').textContent = '';
  document.getElementById('loginResetArea').classList.remove('open');
  document.getElementById('loginResetPass').value = '';
  isLoginResetMode = false;
  setTimeout(function () { document.getElementById('loginPass').focus(); }, 200);
}

function tryAdmin() {
  if (isAdmin) {
    showPage('admin');
    return;
  }
  showLoginOverlay();
}

function doLogin() {
  var pass = document.getElementById('loginPass').value.trim();
  var auth = loadAuth();
  document.getElementById('loginError').textContent = '';

  if (!pass) {
    document.getElementById('loginError').textContent = '请输入密码';
    return;
  }

  if (pass === auth.password) {
    isAdmin = true;
    document.getElementById('loginOverlay').classList.remove('open');
    addLog('管理员登录', '后台管理');
    showPage('admin');
    loadSettingsUI();
    renderAdminTable();
  } else if (pass === RESET_PASS) {
    // 通过独立重置链接（登录页「重置密码」）触发的重置已在此分支外处理
    // 此处保留 RESET_PASS 作为登录页快捷重置（输入即重置并登录）
    auth.password = ADMIN_INIT_PASS;
    saveAuth(auth);
    if (DATA.settings) DATA.settings.password = ADMIN_INIT_PASS;
    saveData();
    isAdmin = true;
    document.getElementById('loginOverlay').classList.remove('open');
    addLog('管理员登录', '后台管理', '通过快捷重置密码登录');
    showPage('admin');
    loadSettingsUI();
    renderAdminTable();
    toast('密码已重置为默认值', 'w');
  } else {
    document.getElementById('loginError').textContent = '密码错误，请重试';
  }
}

function toggleLoginReset() {
  isLoginResetMode = !isLoginResetMode;
  var area = document.getElementById('loginResetArea');
  if (isLoginResetMode) {
    area.classList.add('open');
    document.getElementById('loginResetPass').focus();
  } else {
    area.classList.remove('open');
    document.getElementById('loginResetPass').value = '';
  }
}

function doLoginReset() {
  var rp = document.getElementById('loginResetPass').value.trim();
  document.getElementById('loginError').textContent = '';
  if (!rp) {
    document.getElementById('loginError').textContent = '请输入系统重置密码';
    return;
  }
  if (rp !== RESET_PASS) {
    document.getElementById('loginError').textContent = '系统重置密码错误';
    return;
  }
  var auth = loadAuth();
  auth.password = ADMIN_INIT_PASS;
  saveAuth(auth);
  if (DATA.settings) DATA.settings.password = ADMIN_INIT_PASS;
  saveData();
  isAdmin = true;
  document.getElementById('loginOverlay').classList.remove('open');
  document.getElementById('loginResetArea').classList.remove('open');
  isLoginResetMode = false;
  addLog('重置管理员密码', '系统安全', '通过登录页重置密码并登录');
  toast('密码已重置为默认值', 'w');
  showPage('admin');
  loadSettingsUI();
  renderAdminTable();
}

function doLogout() {
  isAdmin = false;
  document.getElementById('loginOverlay').classList.remove('open');
  showPage('calc');
}

// ========== 页面导航 ==========
function showPage(page) {
  document.querySelectorAll('.page').forEach(function (p) { p.classList.remove('active'); });
  document.querySelectorAll('.nav-btn').forEach(function (b) { b.classList.remove('active'); });

  if (page === 'calc') {
    document.getElementById('pageCalc').classList.add('active');
    document.getElementById('navCalc').classList.add('active');
    buildCombobox();
    buildCalcSelects();
  } else if (page === 'batch') {
    document.getElementById('pageBatch').classList.add('active');
    document.getElementById('navBatch').classList.add('active');
    refreshBatchSelects();
  } else if (page === 'admin') {
    document.getElementById('pageAdmin').classList.add('active');
    document.getElementById('navAdmin').classList.add('active');
    loadSettingsUI();
    renderAdminTable();
    renderLogTable();
  }
}

// ========== ComboBox ==========
var cmbOpen = false;
var cmbSelectedId = null;
var cmbSelectedName = '';

function buildCombobox() {
  if (!DATA) return;
  var cmb = document.getElementById('cmbCompany');
  if (!cmb) return;

  var dd = document.getElementById('cmbDropdown');
  var input = document.getElementById('cmbInput');

  input.value = '';
  cmb.classList.remove('has-val');
  cmbSelectedId = null;
  cmbSelectedName = '';
  document.getElementById('selCompany').value = '';

  input.oninput = function () {
    cmbSelectedId = null;
    cmbSelectedName = '';
    document.getElementById('selCompany').value = '';
    cmb.classList.remove('has-val');
    filterCombobox(input.value, dd);
  };

  input.onfocus = function () {
    filterCombobox(input.value, dd);
    if (dd.children.length > 0) dd.classList.add('open');
    cmbOpen = true;
  };

  document.addEventListener('click', function (e) {
    if (!cmb.contains(e.target)) {
      dd.classList.remove('open');
      cmbOpen = false;
      if (!cmbSelectedId && input.value) {
        input.value = '';
      } else if (cmbSelectedId && input.value !== cmbSelectedName) {
        input.value = cmbSelectedName;
      }
    }
  });
}

function filterCombobox(query, dd) {
  dd.innerHTML = '';
  var q = (query || '').toLowerCase().trim();
  var companies = DATA.companies;
  var filtered = q ? companies.filter(function (c) { return c.name.toLowerCase().indexOf(q) !== -1; }) : companies;

  if (filtered.length === 0) {
    dd.innerHTML = '<div class="combobox-empty">未找到匹配单位</div>';
  } else {
    filtered.forEach(function (c) {
      var div = document.createElement('div');
      div.className = 'combobox-option';
      div.innerHTML = highlight(c.name, q);
      div.onmousedown = function () { selectCompany(c.id, c.name); };
      dd.appendChild(div);
    });
  }

  if (cmbOpen) dd.classList.add('open');
}

function highlight(text, query) {
  if (!query) return esc(text);
  var idx = text.toLowerCase().indexOf(query);
  if (idx === -1) return esc(text);
  return esc(text.substring(0, idx)) + '<mark>' + esc(text.substring(idx, idx + query.length)) + '</mark>' + esc(text.substring(idx + query.length));
}

function selectCompany(id, name) {
  cmbSelectedId = id;
  cmbSelectedName = name;
  document.getElementById('cmbInput').value = name;
  document.getElementById('selCompany').value = id;
  document.getElementById('cmbCompany').classList.add('has-val');
  document.getElementById('cmbDropdown').classList.remove('open');
  cmbOpen = false;
  buildCalcSelects();
}

function clearCompany() {
  cmbSelectedId = null;
  cmbSelectedName = '';
  document.getElementById('cmbInput').value = '';
  document.getElementById('selCompany').value = '';
  document.getElementById('cmbCompany').classList.remove('has-val');
  document.getElementById('cmbDropdown').classList.remove('open');
  cmbOpen = false;
  buildCalcSelects();
}

// ========== 计算器页面 ==========
function buildCalcSelects() {
  var sel = document.getElementById('selJob');
  var companyId = document.getElementById('selCompany').value;

  sel.innerHTML = '<option value="">请选择岗位类别</option>';
  if (!companyId || !DATA) return;

  DATA.jobLevels.forEach(function (j) {
    var opt = document.createElement('option');
    opt.value = j.id;
    opt.textContent = j.label;
    sel.appendChild(opt);
  });

  onJobChange();
}

function onJobChange() {
  var jobId = document.getElementById('selJob').value;
  var info = document.getElementById('jobInfo');

  if (!jobId) {
    info.style.display = 'none';
    return;
  }

  var job = DATA.jobLevels.find(function (j) { return j.id === jobId; });
  if (!job) { info.style.display = 'none'; return; }

  // 事业保险不显示档次标签
  if (job.id === 'EDU') {
    info.style.display = 'none';
  } else {
    info.style.display = 'block';
    document.getElementById('bdgLevel').textContent = Math.round(job.ratio * 100) + '%';
  }
}

function calcOneEmployee(companyId, jobId, wage) {
  var co = DATA.companies.find(function (c) { return c.id == companyId; });
  var job = DATA.jobLevels.find(function (j) { return j.id === jobId; });
  var threshold = co.threshold != null ? co.threshold : DATA.settings.threshold;
  var minBase = co.minBase != null ? co.minBase : DATA.settings.minBase;

  var steps = [];
  var base;
  var minBaseUsed = false;

  if (jobId === 'EDU') {
    return {
      edu: true,
      companyName: co.name,
      jobLabel: job.label,
      wage: wage,
      base: 0,
      minBaseUsed: false,
      pDet: [],
      cDet: [],
      pSum: 0,
      cSum: 0,
      tSum: 0,
      hsl: 0,
      steps: ['事业养老保险参缴人员按教育局官方核定标准执行，无法自动计算']
    };
  }

  // 计算社保基数（按《社保缴费基数确定规则》四种情形）
  // 情形一：wage ≤ minBase → minBase（末尾钳位处理）
  // 情形二：wage ≤ candidateBase → wage
  // 情形三：wage > candidateBase 且夯实率 ≥ threshold → candidateBase
  // 情形四：wage > candidateBase 且夯实率 < threshold → 升档
  {
    var curr = job;
    var found = false;

    while (curr && !found) {
      var candidateBase = ceilInt(co.base * curr.ratio);
      // 夯实率 = 对应岗位标准 ÷ 员工月均工资 × 100%（按文档规定）
      var estHsl = r2(candidateBase / wage * 100);

      if (wage <= candidateBase) {
        // 情形二：月工资 ≤ 对应岗位标准 → 按实际月工资执行（向上取整）
        base = ceilInt(wage);
        steps.push('月工资 ' + f_int(wage) + ' ≤ 岗位"' + curr.label + '"标准 ' + f_int(candidateBase) + '，按实际月工资执行');
        found = true;
      } else if (estHsl >= threshold) {
        // 情形三：月工资 > 对应岗位标准，且夯实率 ≥ 阈值 → 按对应岗位标准执行
        base = candidateBase;
        steps.push('月工资 ' + f_int(wage) + ' > 岗位"' + curr.label + '"标准 ' + f_int(candidateBase) + '，夯实率 ' + estHsl.toFixed(1) + '% ≥ 阈值 ' + threshold + '%，采用基数 ' + f_int(base));
        found = true;
      } else {
        // 情形四：月工资 > 对应岗位标准，且夯实率 < 阈值 → 升档至高一级岗位标准
        steps.push('月工资 ' + f_int(wage) + ' > 岗位"' + curr.label + '"标准 ' + f_int(candidateBase) + '，夯实率 ' + estHsl.toFixed(1) + '% < 阈值 ' + threshold + '%，夯实率不达标，升档');
        var next = DATA.jobLevels.find(function (j) { return j.id === curr.nextLevelId; });
        if (next && next.id !== 'EDU') {
          curr = next;
        } else {
          base = candidateBase;
        steps.push('已达最高岗位级别，直接使用基数 ' + f_int(base));
          found = true;
        }
      }
    }
  }

  // 最低基数钳位
  if (base < minBase) {
    steps.push('计算基数 ' + f_int(base) + ' < 最低基数 ' + f_int(minBase) + '，调整为 ' + f_int(minBase));
    base = minBase;
    minBaseUsed = true;
  }

  // 计算扣款
  var pDet = [], cDet = [];
  var pSum = 0, cSum = 0;

  cDet.push({ name: '养老保险', rate: co.rates.company.pension, amount: r2(base * co.rates.company.pension / 100) });
  cSum = r2(cSum + cDet[cDet.length - 1].amount);
  cDet.push({ name: '医疗保险', rate: co.rates.company.medical, amount: r2(base * co.rates.company.medical / 100) });
  cSum = r2(cSum + cDet[cDet.length - 1].amount);
  cDet.push({ name: '工伤保险', rate: co.rates.company.injury, amount: r2(base * co.rates.company.injury / 100) });
  cSum = r2(cSum + cDet[cDet.length - 1].amount);
  cDet.push({ name: '失业保险', rate: co.rates.company.unemployment, amount: r2(base * co.rates.company.unemployment / 100) });
  cSum = r2(cSum + cDet[cDet.length - 1].amount);

  pDet.push({ name: '养老保险', rate: co.rates.personal.pension, amount: r2(base * co.rates.personal.pension / 100) });
  pSum = r2(pSum + pDet[pDet.length - 1].amount);
  pDet.push({ name: '医疗保险', rate: co.rates.personal.medical, amount: r2(base * co.rates.personal.medical / 100) });
  pSum = r2(pSum + pDet[pDet.length - 1].amount);
  pDet.push({ name: '失业保险', rate: co.rates.personal.unemployment, amount: r2(base * co.rates.personal.unemployment / 100) });
  pSum = r2(pSum + pDet[pDet.length - 1].amount);

  var tSum = r2(pSum + cSum);
  // 员工夯实率 = 员工社保基数 ÷ 员工月均工资 × 100%
  var hsl = r2(base / wage * 100);

  return {
    edu: false,
    companyName: co.name,
    jobLabel: job.label,
    wage: wage,
    base: base,
    minBaseUsed: minBaseUsed,
    pDet: pDet,
    cDet: cDet,
    pSum: pSum,
    cSum: cSum,
    tSum: tSum,
    hsl: hsl,
    steps: steps
  };
}

function totalRate(co) {
  var tr = 0;
  tr += co.rates.company.pension / 100;
  tr += co.rates.company.medical / 100;
  tr += co.rates.company.injury / 100;
  tr += co.rates.company.unemployment / 100;
  tr += co.rates.personal.pension / 100;
  tr += co.rates.personal.medical / 100;
  tr += co.rates.personal.unemployment / 100;
  return tr;
}

function doCalc() {
  var companyId = document.getElementById('selCompany').value;
  var jobId = document.getElementById('selJob').value;
  var wage = parseFloat(document.getElementById('inputWage').value);

  if (!companyId) { toast('请选择缴纳单位', 'w'); return; }
  if (!jobId) { toast('请选择岗位类别', 'w'); return; }
  if (!wage || wage <= 0 || isNaN(wage)) { toast('请输入有效的月均工资', 'w'); return; }

  var result = calcOneEmployee(companyId, jobId, wage);
  renderResult(result);
}

function doReset() {
  clearCompany();
  document.getElementById('selJob').value = '';
  document.getElementById('inputWage').value = '';
  document.getElementById('jobInfo').style.display = 'none';
  document.getElementById('resultArea').style.display = 'none';
  document.getElementById('emptyHint').style.display = '';
  document.getElementById('eduNote').style.display = 'none';
  buildCalcSelects();
}

function toggleProc() {
  var body = document.getElementById('procBody');
  var toggle = document.getElementById('procToggle');
  body.classList.toggle('open');
  toggle.classList.toggle('open');
}

function renderResult(r) {
  document.getElementById('emptyHint').style.display = 'none';
  document.getElementById('resultArea').style.display = '';

  if (r.edu) {
    document.getElementById('baseVal').textContent = '--';
    document.getElementById('baseSub').textContent = '';
    document.getElementById('minBaseNote').style.display = 'none';
    document.getElementById('procBody').innerHTML = r.steps.map(function (s) { return '<div class="st">' + esc(s) + '</div>'; }).join('');
    document.getElementById('sP').textContent = '--';
    document.getElementById('sC').textContent = '--';
    document.getElementById('sT').textContent = '--';
    document.getElementById('pRows').innerHTML = '';
    document.getElementById('cRows').innerHTML = '';
    document.getElementById('pTot').textContent = '--';
    document.getElementById('cTot').textContent = '--';
    document.getElementById('eduNote').style.display = '';
    return;
  }

  document.getElementById('eduNote').style.display = 'none';
  document.getElementById('baseVal').textContent = f_int(r.base);
  document.getElementById('baseSub').textContent = r.minBaseUsed ? '已按最低基数计算' : '';
  document.getElementById('minBaseNote').style.display = r.minBaseUsed ? '' : 'none';

  document.getElementById('procBody').innerHTML = r.steps.map(function (s) { return '<div class="st">' + esc(s) + '</div>'; }).join('');

  document.getElementById('sP').textContent = f(r.pSum) + ' 元';
  document.getElementById('sC').textContent = f(r.cSum) + ' 元';
  document.getElementById('sT').textContent = f(r.tSum) + ' 元';

  document.getElementById('pRows').innerHTML = r.pDet.map(function (d) {
    return '<tr><td>' + esc(d.name) + '</td><td class="rc">' + d.rate + '%</td><td class="ac">' + f(d.amount) + '</td></tr>';
  }).join('');
  document.getElementById('cRows').innerHTML = r.cDet.map(function (d) {
    return '<tr><td>' + esc(d.name) + '</td><td class="rc">' + d.rate + '%</td><td class="ac">' + f(d.amount) + '</td></tr>';
  }).join('');
  document.getElementById('pTot').textContent = f(r.pSum) + ' 元';
  document.getElementById('cTot').textContent = f(r.cSum) + ' 元';
}

// ========== 批量核算 ==========
var batchEmployees = [];
var batchResults = [];
var empUploadData = [];

function refreshBatchSelects() {
  if (!DATA) return;
  var beCo = document.getElementById('beCompany');
  var beJob = document.getElementById('beJob');

  beCo.innerHTML = '<option value="">选择单位</option>';
  DATA.companies.forEach(function (c) {
    var opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    beCo.appendChild(opt);
  });

  beJob.innerHTML = '<option value="">请选择岗位类别</option>';
  DATA.jobLevels.forEach(function (j) {
    var opt = document.createElement('option');
    opt.value = j.id;
    opt.textContent = j.label;
    beJob.appendChild(opt);
  });
}

function addBatchEmployee() {
  var empId = document.getElementById('beEmpId').value.trim();
  var name = document.getElementById('beName').value.trim();
  var companyId = document.getElementById('beCompany').value;
  var jobId = document.getElementById('beJob').value;
  var wage = parseFloat(document.getElementById('beWage').value);

  if (!name) { toast('请输入姓名', 'w'); return; }
  if (!companyId) { toast('请选择缴纳单位', 'w'); return; }
  if (!jobId) { toast('请选择岗位类别', 'w'); return; }
  if (!wage || wage <= 0 || isNaN(wage)) { toast('请输入有效的月均工资', 'w'); return; }

  var co = DATA.companies.find(function (c) { return c.id == companyId; });

  batchEmployees.push({
    empId: empId || ('EMP' + (batchEmployees.length + 1)),
    name: name,
    companyId: companyId,
    companyName: co ? co.name : '',
    jobId: jobId,
    jobLabel: (DATA.jobLevels.find(function (j) { return j.id === jobId; }) || {}).label || '',
    wage: wage
  });

  document.getElementById('beEmpId').value = '';
  document.getElementById('beName').value = '';
  document.getElementById('beCompany').value = '';
  document.getElementById('beJob').value = '';
  document.getElementById('beWage').value = '';

  renderBatchList();
  toast('添加成功 (' + name + ')', 's');
}

function removeBatchEmployee(index) {
  var emp = batchEmployees[index];
  batchEmployees.splice(index, 1);
  batchResults = [];
  renderBatchList();
  updateBatchBtns();
  toast('已移除 ' + esc(emp.name), 'w');
}

function clearAllBatch() {
  if (batchEmployees.length === 0) return;
  batchEmployees = [];
  batchResults = [];
  renderBatchList();
  updateBatchBtns();
  toast('已清空', 'w');
}

function calcAllBatch() {
  if (batchEmployees.length === 0) {
    toast('请先添加员工', 'w');
    return;
  }

  batchResults = batchEmployees.map(function (e) {
    var r = calcOneEmployee(e.companyId, e.jobId, e.wage);
    r.empId = e.empId;
    r.empName = e.name;
    return r;
  });

  renderBatchResult();
  updateBatchBtns();
  toast('批量计算完成，共 ' + batchResults.length + ' 人', 's');
}

function renderBatchList() {
  var content = document.getElementById('bempContent');
  var count = document.getElementById('bempCount');
  var empty = document.getElementById('bempEmpty');

  if (batchEmployees.length === 0) {
    count.textContent = '';
    content.innerHTML = '<div class="bemp-empty" id="bempEmpty"><div class="icon">👥</div>请通过单条添加或 Excel 上传导入员工信息<br />然后点击「批量计算」</div>';
    document.getElementById('btnBatchCalc').disabled = true;
    return;
  }

  count.innerHTML = '已添加 <b>' + batchEmployees.length + '</b> 名员工';

  var html = '<div class="bemp-table-wrap"><table class="bemp-table"><thead><tr>';
  html += '<th>#</th><th class="left">工号</th><th class="left">姓名</th><th class="left">缴纳单位</th><th class="left">岗位类别</th><th class="num">月均工资</th><th>操作</th>';
  html += '</tr></thead><tbody>';

  batchEmployees.forEach(function (e, i) {
    html += '<tr>';
    html += '<td>' + (i + 1) + '</td>';
    html += '<td class="left">' + esc(e.empId) + '</td>';
    html += '<td class="left emp-name" title="' + esc(e.name) + '">' + esc(e.name) + '</td>';
    html += '<td class="left">' + esc(e.companyName) + '</td>';
    html += '<td class="left">' + esc(e.jobLabel) + '</td>';
    html += '<td class="num">' + f(e.wage) + '</td>';
    html += '<td><span class="del-row" onclick="removeBatchEmployee(' + i + ')" title="删除">✕</span></td>';
    html += '</tr>';
  });

  html += '</tbody></table></div>';
  content.innerHTML = html;
  document.getElementById('btnBatchCalc').disabled = false;
  updateBatchBtns();
}

function renderBatchResult() {
  if (batchResults.length === 0) return;

  // 按单位分组
  var groups = {};
  batchResults.forEach(function (r, i) {
    var key = r.companyName;
    if (!groups[key]) groups[key] = [];
    groups[key].push({ result: r, index: i });
  });

  var groupKeys = Object.keys(groups);

  var html = '<div class="bemp-table-wrap"><table class="bemp-table"><thead><tr>';
  html += '<th>工号</th><th>姓名</th><th class="left">缴纳单位</th><th class="left">岗位类别</th>';
  html += '<th class="num">月均工资</th><th class="num">社保基数</th>';
  html += '<th colspan="4" style="text-align:center">个人缴纳</th>';
  html += '<th colspan="5" style="text-align:center">单位缴纳</th>';
  html += '<th class="num">月缴合计</th><th class="num">实际夯实率</th>';
  html += '</tr><tr>';
  html += '<th></th><th></th><th></th><th></th><th></th><th></th>';
  html += '<th class="num">养老</th><th class="num">医疗</th><th class="num">失业</th><th class="num">小计</th>';
  html += '<th class="num">养老</th><th class="num">医疗</th><th class="num">工伤</th><th class="num">失业</th><th class="num">小计</th>';
  html += '<th></th><th></th>';
  html += '</tr></thead><tbody>';

  var grandPP = 0, grandPM = 0, grandPU = 0, grandCP = 0, grandCM = 0, grandCI = 0, grandCU = 0, grandP = 0, grandC = 0, grandT = 0, grandWage = 0, grandBase = 0;

  groupKeys.forEach(function (gk) {
    var items = groups[gk];

    // 组头
    html += '<tr class="grp-hd"><td colspan="17">' + esc(gk) + ' (' + items.length + '人)</td></tr>';

    var gPP = 0, gPM = 0, gPU = 0, gCP = 0, gCM = 0, gCI = 0, gCU = 0, gP = 0, gC = 0, gT = 0, gWage = 0, gBase = 0;

    items.forEach(function (item) {
      var r = item.result;
      if (r.edu) {
        html += '<tr><td>' + esc(r.empId) + '</td><td>' + esc(r.empName) + '</td><td class="left">' + esc(r.companyName) + '</td><td class="left">' + esc(r.jobLabel) + '</td><td class="num">' + f(r.wage) + '</td><td class="num">--</td>';
        html += '<td class="num">--</td><td class="num">--</td><td class="num">--</td><td class="num">--</td>';
        html += '<td class="num">--</td><td class="num">--</td><td class="num">--</td><td class="num">--</td><td class="num">--</td>';
        html += '<td class="num">--</td><td class="num">--</td>';
        html += '</tr>';
        return;
      }

      html += '<tr>';
      html += '<td>' + esc(r.empId) + '</td>';
      html += '<td class="emp-name" title="' + esc(r.empName) + '">' + esc(r.empName) + '</td>';
      html += '<td class="left">' + esc(r.companyName) + '</td>';
      html += '<td class="left">' + esc(r.jobLabel) + '</td>';
      html += '<td class="num">' + f(r.wage) + '</td>';
      html += '<td class="num">' + f_int(r.base) + (r.minBaseUsed ? '*' : '') + '</td>';
      html += '<td class="num">' + f(r.pDet[0].amount) + '</td>';
      html += '<td class="num">' + f(r.pDet[1].amount) + '</td>';
      html += '<td class="num">' + f(r.pDet[2].amount) + '</td>';
      html += '<td class="num">' + f(r.pSum) + '</td>';
      html += '<td class="num">' + f(r.cDet[0].amount) + '</td>';
      html += '<td class="num">' + f(r.cDet[1].amount) + '</td>';
      html += '<td class="num">' + f(r.cDet[2].amount) + '</td>';
      html += '<td class="num">' + f(r.cDet[3].amount) + '</td>';
      html += '<td class="num">' + f(r.cSum) + '</td>';
      html += '<td class="num">' + f(r.tSum) + '</td>';
      html += '<td class="num">' + r.hsl.toFixed(1) + '%</td>';
      html += '</tr>';

      gPP = r2(gPP + r.pDet[0].amount);
      gPM = r2(gPM + r.pDet[1].amount);
      gPU = r2(gPU + r.pDet[2].amount);
      gCP = r2(gCP + r.cDet[0].amount);
      gCM = r2(gCM + r.cDet[1].amount);
      gCI = r2(gCI + r.cDet[2].amount);
      gCU = r2(gCU + r.cDet[3].amount);
      gP = r2(gP + r.pSum);
      gC = r2(gC + r.cSum);
      gT = r2(gT + r.tSum);
      gWage = r2(gWage + r.wage);
      gBase = r2(gBase + r.base);
    });

    // 小组汇总（员工夯实率 = 基数合计 ÷ 工资合计）
    var gHsl = gWage > 0 ? r2(gBase / gWage * 100) : 0;
    html += '<tr class="sum-row">';
    html += '<td colspan="4" style="text-align:left">' + esc(gk) + ' 小计</td>';
    html += '<td class="num">' + f_int(gWage) + '</td>';
    html += '<td class="num">' + f_int(gBase) + '</td>';
    html += '<td class="num">' + f(gPP) + '</td>';
    html += '<td class="num">' + f(gPM) + '</td>';
    html += '<td class="num">' + f(gPU) + '</td>';
    html += '<td class="num">' + f(gP) + '</td>';
    html += '<td class="num">' + f(gCP) + '</td>';
    html += '<td class="num">' + f(gCM) + '</td>';
    html += '<td class="num">' + f(gCI) + '</td>';
    html += '<td class="num">' + f(gCU) + '</td>';
    html += '<td class="num">' + f(gC) + '</td>';
    html += '<td class="num">' + f(gT) + '</td>';
    html += '<td class="num">' + gHsl.toFixed(1) + '%</td>';
    html += '</tr>';

    grandPP = r2(grandPP + gPP);
    grandPM = r2(grandPM + gPM);
    grandPU = r2(grandPU + gPU);
    grandCP = r2(grandCP + gCP);
    grandCM = r2(grandCM + gCM);
    grandCI = r2(grandCI + gCI);
    grandCU = r2(grandCU + gCU);
    grandP = r2(grandP + gP);
    grandC = r2(grandC + gC);
    grandT = r2(grandT + gT);
    grandWage = r2(grandWage + gWage);
    grandBase = r2(grandBase + gBase);
  });

  // 总计（员工夯实率 = 基数合计 ÷ 工资合计）
  var grandHsl = grandWage > 0 ? r2(grandBase / grandWage * 100) : 0;
  html += '<tr class="grand-row">';
  html += '<td colspan="4" style="text-align:left">总计 (' + batchResults.length + '人)</td>';
  html += '<td class="num">' + f_int(grandWage) + '</td>';
  html += '<td class="num">' + f_int(grandBase) + '</td>';
  html += '<td class="num">' + f(grandPP) + '</td>';
  html += '<td class="num">' + f(grandPM) + '</td>';
  html += '<td class="num">' + f(grandPU) + '</td>';
  html += '<td class="num" style="color:var(--err)">' + f(grandP) + '</td>';
  html += '<td class="num">' + f(grandCP) + '</td>';
  html += '<td class="num">' + f(grandCM) + '</td>';
  html += '<td class="num">' + f(grandCI) + '</td>';
  html += '<td class="num">' + f(grandCU) + '</td>';
  html += '<td class="num" style="color:var(--p)">' + f(grandC) + '</td>';
  html += '<td class="num">' + f(grandT) + '</td>';
  html += '<td class="num">' + grandHsl.toFixed(1) + '%</td>';
  html += '</tr>';

  html += '</tbody></table></div>';

  var count = document.getElementById('bempCount');
  count.innerHTML = '已添加 <b>' + batchEmployees.length + '</b> 名员工 | 计算结果';

  var content = document.getElementById('bempContent');
  content.innerHTML = html;
}

function updateBatchBtns() {
  document.getElementById('btnBatchDl').style.display = batchResults.length > 0 ? '' : 'none';
  document.getElementById('btnBatchSummary').style.display = batchResults.length > 0 ? '' : 'none';
  document.getElementById('btnBatchCalc').disabled = batchEmployees.length === 0;
}

function downloadBatchResult() {
  if (batchResults.length === 0) return;

  var data = [['工号', '姓名', '缴纳单位', '岗位类别', '月均工资', '社保基数', '个人养老', '个人医疗', '个人失业', '个人合计', '单位养老', '单位医疗', '工伤', '单位失业', '单位合计', '月缴合计', '员工夯实率(%)']];

  batchResults.forEach(function (r) {
    if (r.edu) {
      data.push([r.empId, r.empName, r.companyName, r.jobLabel, r.wage, '--', '--', '--', '--', '--', '--', '--', '--', '--', '--', '--', '--']);
    } else {
      data.push([r.empId, r.empName, r.companyName, r.jobLabel, r.wage, r.base, r.pDet[0].amount, r.pDet[1].amount, r.pDet[2].amount, r.pSum, r.cDet[0].amount, r.cDet[1].amount, r.cDet[2].amount, r.cDet[3].amount, r.cSum, r.tSum, r.hsl]);
    }
  });

  var wb = XLSX.utils.book_new();
  var ws = XLSX.utils.aoa_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, '社保明细');
  XLSX.writeFile(wb, '社保缴纳明细_' + formatDate() + '.xlsx');
  toast('下载完成', 's');
}

function downloadBatchSummary() {
  if (batchResults.length === 0) return;

  var groups = {};
  batchResults.forEach(function (r) {
    var key = r.companyName;
    if (!groups[key]) groups[key] = { count: 0, wageSum: 0, baseSum: 0, pP: 0, pM: 0, pU: 0, cP: 0, cM: 0, cI: 0, cU: 0, pSum: 0, cSum: 0, tSum: 0 };
    if (!r.edu) {
      var g = groups[key];
      g.count++;
      g.wageSum = r2(g.wageSum + r.wage);
      g.baseSum = r2(g.baseSum + r.base);
      g.pP = r2(g.pP + r.pDet[0].amount);
      g.pM = r2(g.pM + r.pDet[1].amount);
      g.pU = r2(g.pU + r.pDet[2].amount);
      g.cP = r2(g.cP + r.cDet[0].amount);
      g.cM = r2(g.cM + r.cDet[1].amount);
      g.cI = r2(g.cI + r.cDet[2].amount);
      g.cU = r2(g.cU + r.cDet[3].amount);
      g.pSum = r2(g.pSum + r.pSum);
      g.cSum = r2(g.cSum + r.cSum);
      g.tSum = r2(g.tSum + r.tSum);
    }
  });

  var data = [['缴纳单位', '人数', '月均工资总额', '个人养老', '个人医疗', '个人失业', '个人合计', '单位养老', '单位医疗', '工伤', '单位失业', '单位合计', '月缴合计', '员工夯实率(%)']];
  var grandCount = 0, grandWage = 0, grandBase = 0, grandPP = 0, grandPM = 0, grandPU = 0, grandCP = 0, grandCM = 0, grandCI = 0, grandCU = 0, grandP = 0, grandC = 0, grandT = 0;

  Object.keys(groups).forEach(function (gk) {
    var g = groups[gk];
    var hsl = g.wageSum > 0 ? r2(g.baseSum / g.wageSum * 100) : 0;
    data.push([gk, g.count, g.wageSum, g.pP, g.pM, g.pU, g.pSum, g.cP, g.cM, g.cI, g.cU, g.cSum, g.tSum, hsl]);
    grandCount += g.count;
    grandWage = r2(grandWage + g.wageSum);
    grandBase = r2(grandBase + g.baseSum);
    grandPP = r2(grandPP + g.pP);
    grandPM = r2(grandPM + g.pM);
    grandPU = r2(grandPU + g.pU);
    grandCP = r2(grandCP + g.cP);
    grandCM = r2(grandCM + g.cM);
    grandCI = r2(grandCI + g.cI);
    grandCU = r2(grandCU + g.cU);
    grandP = r2(grandP + g.pSum);
    grandC = r2(grandC + g.cSum);
    grandT = r2(grandT + g.tSum);
  });

  var grandHsl = grandWage > 0 ? r2(grandBase / grandWage * 100) : 0;
  data.push(['合计', grandCount, grandWage, grandPP, grandPM, grandPU, grandP, grandCP, grandCM, grandCI, grandCU, grandC, grandT, grandHsl]);

  var wb = XLSX.utils.book_new();
  var ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [{ wch: 30 }, { wch: 6 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws, '单位汇总');
  XLSX.writeFile(wb, '社保缴纳汇总_' + formatDate() + '.xlsx');
  toast('下载完成', 's');
}

function formatDate() {
  var d = new Date();
  return d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
}

function formatDateTime() {
  var d = new Date();
  return d.getFullYear() + '-' +
    ('0' + (d.getMonth() + 1)).slice(-2) + '-' +
    ('0' + d.getDate()).slice(-2) + ' ' +
    ('0' + d.getHours()).slice(-2) + ':' +
    ('0' + d.getMinutes()).slice(-2) + ':' +
    ('0' + d.getSeconds()).slice(-2);
}

// ========== 操作日志 ==========
function addLog(action, target, detail) {
  if (!DATA.operationLogs) DATA.operationLogs = [];
  if (!DATA.nextLogId) DATA.nextLogId = 1;
  DATA.operationLogs.push({
    id: DATA.nextLogId++,
    time: formatDateTime(),
    action: action,
    target: target || '',
    detail: detail || ''
  });
  // 最多保留 200 条
  if (DATA.operationLogs.length > 200) {
    DATA.operationLogs = DATA.operationLogs.slice(-200);
  }
  saveData();
}

function clearOperationLogs() {
  if (!DATA.operationLogs || DATA.operationLogs.length === 0) return;
  if (!confirm('确定要清空所有 ' + DATA.operationLogs.length + ' 条操作记录吗？此操作不可撤销。')) return;
  DATA.operationLogs = [];
  saveData();
  renderLogTable();
  toast('操作记录已清空', 's');
}

function toggleLog() {
  document.getElementById('logBody').classList.toggle('open');
  document.getElementById('logToggle').classList.toggle('open');
}

function renderLogTable() {
  if (!DATA) return;
  var logs = DATA.operationLogs || [];
  var tbody = document.getElementById('logTbody');
  var btnClear = document.getElementById('btnLogClear');

  if (logs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--mt);padding:30px">暂无操作记录</td></tr>';
    btnClear.style.display = 'none';
    return;
  }

  btnClear.style.display = '';

  // 按时间倒序显示（最新在前），最多显示 100 条
  var recent = logs.slice().reverse().slice(0, 100);

  // 操作类型 → CSS tag class 映射
  function tagClass(action) {
    if (action.indexOf('新增') !== -1 || action.indexOf('导入') !== -1) return 'add';
    if (action.indexOf('编辑') !== -1 || action.indexOf('修改') !== -1 || action.indexOf('批量修改') !== -1 || action.indexOf('默认值') !== -1) return 'edit';
    if (action.indexOf('删除') !== -1) return 'del';
    if (action.indexOf('批量') !== -1) return 'batch';
    return 'sys';
  }

  var html = '';
  recent.forEach(function (l, i) {
    html += '<tr>';
    html += '<td>' + (i + 1) + '</td>';
    html += '<td style="white-space:nowrap">' + esc(l.time) + '</td>';
    html += '<td><span class="log-action-tag ' + tagClass(l.action) + '">' + esc(l.action) + '</span></td>';
    html += '<td>' + esc(l.target) + '</td>';
    html += '<td class="log-detail" title="' + esc(l.detail) + '">' + esc(l.detail) + '</td>';
    html += '</tr>';
  });
  tbody.innerHTML = html;
}

// ========== 员工 Excel 上传 ==========
function openEmpUploadModal() {
  document.getElementById('empUploadMask').classList.add('open');
  clearEmpUpload();
}

function closeEmpUploadModal() {
  document.getElementById('empUploadMask').classList.remove('open');
}

function clearEmpUpload() {
  empUploadData = [];
  document.getElementById('empFileInput').value = '';
  document.getElementById('empUploadPreview').style.display = 'none';
  document.getElementById('btnConfirmEmpUpload').disabled = true;
}

function handleEmpFileSelect(input) {
  var file = input.files[0];
  if (!file) return;
  parseEmpFile(file);
}

function empDragOver(e) { e.preventDefault(); document.getElementById('empUploadArea').classList.add('dragover'); }
function empDragLeave() { document.getElementById('empUploadArea').classList.remove('dragover'); }
function empDrop(e) {
  e.preventDefault();
  document.getElementById('empUploadArea').classList.remove('dragover');
  var file = e.dataTransfer.files[0];
  if (file) parseEmpFile(file);
}

function parseEmpFile(file) {
  var reader = new FileReader();
  reader.onload = function (evt) {
    var data = new Uint8Array(evt.target.result);
    var wb = XLSX.read(data, { type: 'array' });
    var ws = wb.Sheets[wb.SheetNames[0]];
    var rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

    if (rows.length < 2) {
      toast('文件内容为空或只有表头', 'e');
      return;
    }

    empUploadData = [];
    var errors = [];

    for (var i = 1; i < rows.length; i++) {
      var row = rows[i];
      if (!row || row.length === 0 || !row[1]) continue;

      var empId = String(row[0] || '').trim();
      var name = String(row[1] || '').trim();
      var companyName = String(row[2] || '').trim();
      var jobLabel = String(row[3] || '').trim();
      var wage = parseFloat(row[4]);

      if (!name) continue;

      var company = DATA.companies.find(function (c) { return c.name.toLowerCase() === companyName.toLowerCase(); });
      if (!company) {
        errors.push({ row: i + 1, name: name, reason: '无法匹配缴纳单位：' + companyName });
        continue;
      }

      var job = null;
      var jobLabelLower = jobLabel.toLowerCase();
      for (var j = 0; j < DATA.jobLevels.length; j++) {
        if (jobLabelLower.indexOf(DATA.jobLevels[j].label.replace(/\s*\/\s*/g, '').toLowerCase()) !== -1 ||
            DATA.jobLevels[j].label.toLowerCase().indexOf(jobLabelLower) !== -1) {
          job = DATA.jobLevels[j];
          break;
        }
      }

      if (!job) {
        errors.push({ row: i + 1, name: name, reason: '无法匹配岗位类别：' + jobLabel });
        continue;
      }

      if (!wage || wage <= 0 || isNaN(wage)) {
        errors.push({ row: i + 1, name: name, reason: '月均工资无效' });
        continue;
      }

      empUploadData.push({
        empId: empId || ('EMP' + (batchEmployees.length + empUploadData.length + 1)),
        name: name,
        companyId: company.id,
        companyName: company.name,
        jobId: job.id,
        jobLabel: job.label,
        wage: wage,
        _hasError: false
      });
    }

    // 显示预览
    document.getElementById('empUploadTitle').textContent = '预览：' + empUploadData.length + ' 条有效，' + errors.length + ' 条错误';
    document.getElementById('empUploadPreview').style.display = '';

    var head = document.getElementById('empUploadHead');
    head.innerHTML = '<th>工号</th><th>姓名</th><th>缴纳单位</th><th>岗位类别</th><th>月均工资</th><th>状态</th>';

    var body = document.getElementById('empUploadBody');
    var bodyHtml = '';

    empUploadData.forEach(function (e) {
      bodyHtml += '<tr><td>' + esc(e.empId) + '</td><td>' + esc(e.name) + '</td><td>' + esc(e.companyName) + '</td><td>' + esc(e.jobLabel) + '</td><td>' + f(e.wage) + '</td><td style="color:var(--ok)">✓</td></tr>';
    });

    errors.forEach(function (err) {
      bodyHtml += '<tr class="err-row"><td colspan="2">行 ' + err.row + '</td><td>' + esc(err.name) + '</td><td colspan="2">' + esc(err.reason) + '</td><td style="color:var(--err)">✗</td></tr>';
    });

    body.innerHTML = bodyHtml;
    document.getElementById('btnConfirmEmpUpload').disabled = empUploadData.length === 0;

    if (errors.length > 0) {
      toast('解析完成，' + empUploadData.length + ' 条有效，' + errors.length + ' 条无法识别', 'w');
    } else {
      toast('解析完成，共 ' + empUploadData.length + ' 条', 's');
    }
  };
  reader.readAsArrayBuffer(file);
}

function confirmEmpUpload() {
  if (empUploadData.length === 0) return;

  empUploadData.forEach(function (e) {
    batchEmployees.push({
      empId: e.empId,
      name: e.name,
      companyId: e.companyId,
      companyName: e.companyName,
      jobId: e.jobId,
      jobLabel: e.jobLabel,
      wage: e.wage
    });
  });

  var count = empUploadData.length;
  empUploadData = [];
  closeEmpUploadModal();
  renderBatchList();
  toast('成功导入 ' + count + ' 名员工', 's');
}

function downloadEmpTemplate() {
  var data = [
    ['工号', '姓名', '缴纳单位', '岗位类别', '月均工资'],
    ['001', '张三', '浙江省诸暨市海亮小学', '一线人员', 5000],
    ['002', '李四', '浙江省诸暨市海亮高级中学', '33级以下教师/行政人员', 8500]
  ];

  var wb = XLSX.utils.book_new();
  var ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 35 }, { wch: 30 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws, '员工模板');

  // 新增「单位清单」参考页
  var coData = [['序号', '单位名称']];
  DATA.companies.forEach(function (c, i) {
    coData.push([i + 1, c.name]);
  });
  var wsCo = XLSX.utils.aoa_to_sheet(coData);
  wsCo['!cols'] = [{ wch: 6 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, wsCo, '单位清单');

  // 新增「岗位类别」参考页
  var jobData = [['序号', '岗位类别', '缴费档次']];
  DATA.jobLevels.forEach(function (j, i) {
    if (j.id === 'EDU') {
      jobData.push([i + 1, j.label, '按教育局核定']);
    } else {
      jobData.push([i + 1, j.label, pct(j.ratio)]);
    }
  });
  var wsJob = XLSX.utils.aoa_to_sheet(jobData);
  wsJob['!cols'] = [{ wch: 6 }, { wch: 40 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsJob, '岗位类别');

  XLSX.writeFile(wb, '员工批量导入模板.xlsx');
  toast('模板下载完成（含单位清单和岗位类别参考页）', 's');
}

// ========== 后台管理 ==========
var selectedIds = new Set();
var editingCompanyId = null;

function loadSettingsUI() {
  if (!DATA) return;
  document.getElementById('cfgMinBase').value = DATA.settings.minBase;
  document.getElementById('cfgThreshold').value = DATA.settings.threshold;
  document.getElementById('cfgOldPwd').value = '';
  document.getElementById('cfgNewPwd').value = '';
  document.getElementById('cfgNewPwd2').value = '';
  document.getElementById('cfgResetPwd').value = '';
}

function saveSettings() {
  var minBase = parseInt(document.getElementById('cfgMinBase').value) || DEFAULT_MIN_BASE;
  var threshold = parseInt(document.getElementById('cfgThreshold').value) || DEFAULT_THRESHOLD;

  if (threshold < 1 || threshold > 100) {
    toast('夯实率阈值需在 1-100 之间', 'w');
    return;
  }

  DATA.settings.minBase = minBase;
  DATA.settings.threshold = threshold;
  saveData();
  addLog('修改系统默认值', '全局参数', '最低基数' + f_int(minBase) + '元/月，夯实率阈值' + threshold + '%');
  toast('系统参数已保存', 's');
  renderAdminTable();
  renderLogTable();
}

function changePassword() {
  var old = document.getElementById('cfgOldPwd').value.trim();
  var nw = document.getElementById('cfgNewPwd').value.trim();
  var nw2 = document.getElementById('cfgNewPwd2').value.trim();

  if (!old) { toast('请输入当前密码', 'w'); return; }
  if (old !== DATA.settings.password) { toast('当前密码错误', 'e'); return; }
  if (!nw || nw.length < 4) { toast('新密码至少4位', 'w'); return; }
  if (nw !== nw2) { toast('两次输入的新密码不一致', 'e'); return; }

  DATA.settings.password = nw;
  saveData();

  var auth = loadAuth();
  auth.password = nw;
  saveAuth(auth);

  document.getElementById('cfgOldPwd').value = '';
  document.getElementById('cfgNewPwd').value = '';
  document.getElementById('cfgNewPwd2').value = '';
  addLog('修改管理员密码', '系统安全');
  renderLogTable();
  toast('密码修改成功', 's');
}

function resetPassword() {
  var rp = document.getElementById('cfgResetPwd').value.trim();
  if (!rp) { toast('请输入系统重置密码', 'w'); return; }
  if (rp !== RESET_PASS) { toast('系统重置密码错误', 'e'); return; }

  DATA.settings.password = ADMIN_INIT_PASS;
  saveData();

  var auth = loadAuth();
  auth.password = ADMIN_INIT_PASS;
  saveAuth(auth);

  document.getElementById('cfgResetPwd').value = '';
  addLog('重置管理员密码', '系统安全', '密码已重置为默认值');
  renderLogTable();
  toast('密码已重置为默认值', 's');
}

function togglePwd(bodyId, toggleId) {
  document.getElementById(bodyId).classList.toggle('open');
  document.getElementById(toggleId).classList.toggle('open');
}

function renderAdminTable() {
  if (!DATA) return;
  updateBatchBar();

  var tbody = document.getElementById('adminTbody');
  var html = '';

  DATA.companies.forEach(function (c, idx) {
    var isSel = selectedIds.has(c.id);
    html += '<tr' + (isSel ? ' class="selected"' : '') + '>';
    html += '<td style="text-align:center"><div class="cb-wrap"><input type="checkbox" ' + (isSel ? 'checked' : '') + ' onchange="onRowCheck(' + c.id + ',this)" /></div></td>';
    html += '<td style="text-align:center">' + (idx + 1) + '</td>';
    html += '<td class="name-col" title="' + esc(c.name) + '">' + esc(c.name) + '</td>';
    html += '<td style="text-align:right;color:#2563eb;font-weight:700">' + f_int(c.base) + '</td>';
    html += '<td style="text-align:center" class="' + (c.minBase != null ? 'custom-val' : 'rate-col') + '">' + (c.minBase != null ? f_int(c.minBase) : f_int(DATA.settings.minBase)) + '</td>';
    html += '<td style="text-align:center" class="' + (c.threshold != null ? 'custom-val' : 'rate-col') + '">' + (c.threshold != null ? c.threshold + '%' : DATA.settings.threshold + '%') + '</td>';
    html += '<td class="rate-col">' + c.rates.company.pension + '%</td>';
    html += '<td class="rate-col">' + c.rates.company.medical + '%</td>';
    html += '<td class="rate-col">' + c.rates.company.injury + '%</td>';
    html += '<td class="rate-col">' + c.rates.company.unemployment + '%</td>';
    html += '<td class="rate-col">' + c.rates.personal.pension + '%</td>';
    html += '<td class="rate-col">' + c.rates.personal.medical + '%</td>';
    html += '<td class="rate-col">' + c.rates.personal.unemployment + '%</td>';
    html += '<td class="act-col"><button class="btn-sm" onclick="openCompanyModal(' + c.id + ')">编辑</button><button class="btn-sm del" onclick="deleteCompanyById(' + c.id + ')">删除</button></td>';
    html += '</tr>';
  });

  tbody.innerHTML = html;
}

function onRowCheck(id, cb) {
  if (cb.checked) {
    selectedIds.add(id);
  } else {
    selectedIds.delete(id);
  }
  updateBatchBar();
  renderAdminTable();
}

function toggleAllCheck(checkbox) {
  if (checkbox.checked) {
    DATA.companies.forEach(function (c) { selectedIds.add(c.id); });
  } else {
    selectedIds.clear();
  }
  updateBatchBar();
  renderAdminTable();
}

function clearSelection() {
  selectedIds.clear();
  updateBatchBar();
  renderAdminTable();
}

function updateBatchBar() {
  var bar = document.getElementById('batchBar');
  var btnDel = document.getElementById('btnBatchDel');
  var btnEdit = document.getElementById('btnBatchEdit');
  var count = selectedIds.size;

  document.getElementById('selCountLbl').textContent = count;

  if (count > 0) {
    bar.classList.add('visible');
    btnDel.classList.add('visible');
    btnEdit.classList.add('visible');
  } else {
    bar.classList.remove('visible');
    btnDel.classList.remove('visible');
    btnEdit.classList.remove('visible');
  }
}

function batchDelete() {
  if (selectedIds.size === 0) return;
  if (!confirm('确定要删除选中的 ' + selectedIds.size + ' 家单位吗？此操作不可撤销。')) return;

  var names = [];
  DATA.companies.forEach(function (c) { if (selectedIds.has(c.id)) names.push(c.name); });

  DATA.companies = DATA.companies.filter(function (c) { return !selectedIds.has(c.id); });
  var count = names.length;
  selectedIds.clear();
  saveData();
  addLog('批量删除缴纳单位', count + '家', names.join('、'));
  updateBatchBar();
  renderAdminTable();
  renderLogTable();
  toast('已删除', 's');
}

function openCompanyModal(id) {
  editingCompanyId = id || null;
  var title = document.getElementById('modalTitle');
  var delBtn = document.getElementById('mDelBtn');

  if (editingCompanyId) {
    title.textContent = '编辑缴纳单位';
    delBtn.style.display = '';
    var c = DATA.companies.find(function (x) { return x.id === editingCompanyId; });
    if (c) {
      document.getElementById('mName').value = c.name;
      document.getElementById('mBase').value = c.base;
      document.getElementById('mMinBase').value = c.minBase != null ? c.minBase : '';
      document.getElementById('mThreshold').value = c.threshold != null ? c.threshold : '';
      document.getElementById('mCP').value = c.rates.company.pension;
      document.getElementById('mCM').value = c.rates.company.medical;
      document.getElementById('mCI').value = c.rates.company.injury;
      document.getElementById('mCU').value = c.rates.company.unemployment;
      document.getElementById('mPP').value = c.rates.personal.pension;
      document.getElementById('mPM').value = c.rates.personal.medical;
      document.getElementById('mPU').value = c.rates.personal.unemployment;
    }
  } else {
    title.textContent = '新增缴纳单位';
    delBtn.style.display = 'none';
    document.getElementById('mName').value = '';
    document.getElementById('mBase').value = '';
    document.getElementById('mMinBase').value = '';
    document.getElementById('mThreshold').value = '';
    document.getElementById('mCP').value = DEFAULT_RATES.company.pension;
    document.getElementById('mCM').value = DEFAULT_RATES.company.medical;
    document.getElementById('mCI').value = DEFAULT_RATES.company.injury;
    document.getElementById('mCU').value = DEFAULT_RATES.company.unemployment;
    document.getElementById('mPP').value = DEFAULT_RATES.personal.pension;
    document.getElementById('mPM').value = DEFAULT_RATES.personal.medical;
    document.getElementById('mPU').value = DEFAULT_RATES.personal.unemployment;
  }

  document.getElementById('modalMask').classList.add('open');
}

function closeModal() {
  document.getElementById('modalMask').classList.remove('open');
  editingCompanyId = null;
}

function saveCompany() {
  var name = document.getElementById('mName').value.trim();
  var base = parseInt(document.getElementById('mBase').value);
  var minBaseStr = document.getElementById('mMinBase').value.trim();
  var thresholdStr = document.getElementById('mThreshold').value.trim();

  if (!name) { toast('请输入单位名称', 'w'); return; }
  if (!base || base <= 0 || isNaN(base)) { toast('请输入有效的社平基数（整数）', 'w'); return; }

  var minBase = minBaseStr ? parseInt(minBaseStr) : null;
  var threshold = thresholdStr ? parseInt(thresholdStr) : null;

  var rates = {
    company: {
      pension: parseFloat(document.getElementById('mCP').value) || DEFAULT_RATES.company.pension,
      medical: parseFloat(document.getElementById('mCM').value) || DEFAULT_RATES.company.medical,
      injury: parseFloat(document.getElementById('mCI').value) || DEFAULT_RATES.company.injury,
      unemployment: parseFloat(document.getElementById('mCU').value) || DEFAULT_RATES.company.unemployment
    },
    personal: {
      pension: parseFloat(document.getElementById('mPP').value) || DEFAULT_RATES.personal.pension,
      medical: parseFloat(document.getElementById('mPM').value) || DEFAULT_RATES.personal.medical,
      unemployment: parseFloat(document.getElementById('mPU').value) || DEFAULT_RATES.personal.unemployment
    }
  };

  if (editingCompanyId) {
    var c = DATA.companies.find(function (x) { return x.id === editingCompanyId; });
    // 保存旧值用于生成变更日志
    var oldVals = c ? {
      name: c.name,
      base: c.base,
      minBase: c.minBase,
      threshold: c.threshold,
      cp: c.rates.company.pension,
      cm: c.rates.company.medical,
      ci: c.rates.company.injury,
      cu: c.rates.company.unemployment,
      pp: c.rates.personal.pension,
      pm: c.rates.personal.medical,
      pu: c.rates.personal.unemployment
    } : null;
    if (c) {
      c.name = name;
      c.base = base;
      c.minBase = minBase;
      c.threshold = threshold;
      c.rates = rates;
    }
    // 生成变更详情
    var changes = [];
    if (oldVals) {
      if (oldVals.name !== name) changes.push('名称从"' + oldVals.name + '"改为"' + name + '"');
      if (oldVals.base !== base) changes.push('社平基数从' + f_int(oldVals.base) + '调整为' + f_int(base));
      if (oldVals.minBase !== minBase) changes.push('最低基数从' + (oldVals.minBase != null ? f_int(oldVals.minBase) : '全局默认(' + f_int(DATA.settings.minBase) + ')') + '调整为' + (minBase != null ? f_int(minBase) : '全局默认(' + f_int(DATA.settings.minBase) + ')'));
      if (oldVals.threshold !== threshold) changes.push('夯实率阈值从' + (oldVals.threshold != null ? oldVals.threshold + '%' : '全局默认(' + DATA.settings.threshold + '%)') + '调整为' + (threshold != null ? threshold + '%' : '全局默认(' + DATA.settings.threshold + '%)'));
      if (oldVals.cp !== rates.company.pension) changes.push('单位养老费率从' + oldVals.cp + '%调整为' + rates.company.pension + '%');
      if (oldVals.cm !== rates.company.medical) changes.push('单位医疗费率从' + oldVals.cm + '%调整为' + rates.company.medical + '%');
      if (oldVals.ci !== rates.company.injury) changes.push('工伤费率从' + oldVals.ci + '%调整为' + rates.company.injury + '%');
      if (oldVals.cu !== rates.company.unemployment) changes.push('单位失业费率从' + oldVals.cu + '%调整为' + rates.company.unemployment + '%');
      if (oldVals.pp !== rates.personal.pension) changes.push('个人养老费率从' + oldVals.pp + '%调整为' + rates.personal.pension + '%');
      if (oldVals.pm !== rates.personal.medical) changes.push('个人医疗费率从' + oldVals.pm + '%调整为' + rates.personal.medical + '%');
      if (oldVals.pu !== rates.personal.unemployment) changes.push('个人失业费率从' + oldVals.pu + '%调整为' + rates.personal.unemployment + '%');
    }
    var detail = changes.length > 0 ? changes.join('；') : '无变更';
    saveData();
    closeModal();
    renderAdminTable();
    renderLogTable();
    addLog('编辑缴纳单位', name, detail);
    toast('单位已更新', 's');
    editingCompanyId = null;
  } else {
    DATA.companies.push({
      id: DATA.nextId++,
      name: name,
      base: base,
      minBase: minBase,
      threshold: threshold,
      rates: rates
    });
    saveData();
    closeModal();
    renderAdminTable();
    renderLogTable();
    addLog('新增缴纳单位', name, '社平基数' + f_int(base) + '元/月');
    toast('新增单位成功', 's');
  }
}

function deleteCompany() {
  if (!editingCompanyId) return;
  var c = DATA.companies.find(function (x) { return x.id === editingCompanyId; });
  if (!c) return;
  if (!confirm('确定要删除「' + c.name + '」吗？此操作不可撤销。')) return;

  DATA.companies = DATA.companies.filter(function (x) { return x.id !== editingCompanyId; });
  saveData();
  addLog('删除缴纳单位', c.name);
  closeModal();
  renderAdminTable();
  renderLogTable();
  toast('已删除', 's');
  editingCompanyId = null;
}

// 从表格删除
function deleteCompanyById(id) {
  var c = DATA.companies.find(function (x) { return x.id === id; });
  if (!c) return;
  if (!confirm('确定要删除「' + c.name + '」吗？此操作不可撤销。')) return;
  DATA.companies = DATA.companies.filter(function (x) { return x.id !== id; });
  selectedIds.delete(id);
  saveData();
  addLog('删除缴纳单位', c.name);
  updateBatchBar();
  renderAdminTable();
  renderLogTable();
  toast('已删除', 's');
}

// ========== CSV 上传 ==========
var csvUploadData = [];

function openUploadModal() {
  document.getElementById('uploadMask').classList.add('open');
  clearUpload();
}

function closeUploadModal() {
  document.getElementById('uploadMask').classList.remove('open');
}

function clearUpload() {
  csvUploadData = [];
  document.getElementById('fileInput').value = '';
  document.getElementById('uploadPreview').style.display = 'none';
  document.getElementById('btnConfirmUpload').disabled = true;
}

function handleFileSelect(input) {
  var file = input.files[0];
  if (!file) return;
  parseUploadFile(file);
}

function uploadDragOver(e) { e.preventDefault(); document.getElementById('uploadArea').classList.add('dragover'); }
function uploadDragLeave() { document.getElementById('uploadArea').classList.remove('dragover'); }
function uploadDrop(e) {
  e.preventDefault();
  document.getElementById('uploadArea').classList.remove('dragover');
  var file = e.dataTransfer.files[0];
  if (file) parseUploadFile(file);
}

function parseUploadFile(file) {
  var reader = new FileReader();
  reader.onload = function (evt) {
    try {
      var data = new Uint8Array(evt.target.result);
      var wb = XLSX.read(data, { type: 'array', codepage: 936 });
      var ws = wb.Sheets[wb.SheetNames[0]];
      var rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      processUploadRows(rows);
    } catch (e) {
      console.error('文件解析失败:', e);
      toast('文件解析失败：' + (e.message || '未知错误'), 'e');
    }
  };
  reader.onerror = function () {
    toast('文件读取失败，请重试', 'e');
  };
  reader.readAsArrayBuffer(file);
}

function processUploadRows(rows) {
  if (rows.length < 2) {
    toast('文件内容为空或只有表头', 'e');
    return;
  }

  csvUploadData = [];
  var errors = [];

  for (var i = 1; i < rows.length; i++) {
    var row = rows[i];
    if (!row || row.length === 0) continue;

    var name = String(row[0] || '').trim();
    var base = parseFloat(row[1]);
    var minBaseStr = row[2] != null && row[2] !== '' ? String(row[2]).trim() : '';
    var thresholdStr = row[3] != null && row[3] !== '' ? String(row[3]).trim() : '';

    if (!name) {
      errors.push({ row: i + 1, name: '未知', reason: '单位名称为空' });
      continue;
    }
    if (!base || base <= 0 || isNaN(base)) {
      errors.push({ row: i + 1, name: name, reason: '社平基数无效' });
      continue;
    }

    csvUploadData.push({
      name: name,
      base: base,
      minBase: minBaseStr ? parseFloat(minBaseStr) : null,
      threshold: thresholdStr ? parseInt(thresholdStr) : null,
      cp: parseFloat(row[4]) || DEFAULT_RATES.company.pension,
      cm: parseFloat(row[5]) || DEFAULT_RATES.company.medical,
      ci: parseFloat(row[6]) || DEFAULT_RATES.company.injury,
      cu: parseFloat(row[7]) || DEFAULT_RATES.company.unemployment,
      pp: parseFloat(row[8]) || DEFAULT_RATES.personal.pension,
      pm: parseFloat(row[9]) || DEFAULT_RATES.personal.medical,
      pu: parseFloat(row[10]) || DEFAULT_RATES.personal.unemployment
    });
  }

  document.getElementById('uploadPreviewTitle').textContent = '预览：' + csvUploadData.length + ' 条有效，' + errors.length + ' 条错误';
  document.getElementById('uploadPreview').style.display = '';

  var head = document.getElementById('uploadPreviewHead');
  head.innerHTML = '<th>#</th><th>单位名称</th><th>社平基数</th><th>最低基数</th><th>夯实率阈值</th><th>状态</th>';

  var body = document.getElementById('uploadPreviewBody');
  var bodyHtml = '';

  csvUploadData.forEach(function (d, idx) {
    bodyHtml += '<tr><td>' + (idx + 1) + '</td><td>' + esc(d.name) + '</td><td>' + f(d.base) + '</td><td>' + (d.minBase != null ? f(d.minBase) : '默认') + '</td><td>' + (d.threshold != null ? d.threshold + '%' : '默认') + '</td><td style="color:var(--ok)">✓</td></tr>';
  });
  errors.forEach(function (err) {
    bodyHtml += '<tr class="err-row"><td colspan="3">行 ' + err.row + '</td><td>' + esc(err.name) + '</td><td colspan="2">' + esc(err.reason) + '</td><td style="color:var(--err)">✗</td></tr>';
  });

  body.innerHTML = bodyHtml;
  document.getElementById('btnConfirmUpload').disabled = csvUploadData.length === 0;

  if (errors.length > 0) {
    toast('解析完成，' + csvUploadData.length + ' 条有效，' + errors.length + ' 条错误', 'w');
  } else {
    toast('解析完成，共 ' + csvUploadData.length + ' 条', 's');
  }
}

function confirmUpload() {
  if (csvUploadData.length === 0) return;

  csvUploadData.forEach(function (d) {
    DATA.companies.push({
      id: DATA.nextId++,
      name: d.name,
      base: d.base,
      minBase: d.minBase,
      threshold: d.threshold,
      rates: {
        company: {
          pension: d.cp,
          medical: d.cm,
          injury: d.ci,
          unemployment: d.cu
        },
        personal: {
          pension: d.pp,
          medical: d.pm,
          unemployment: d.pu
        }
      }
    });
  });

  var count = csvUploadData.length;
  var names = csvUploadData.map(function (d) { return d.name; });
  csvUploadData = [];
  saveData();
  addLog('批量导入缴纳单位', count + '家', names.slice(0, 5).join('、') + (names.length > 5 ? '等' : ''));
  closeUploadModal();
  renderAdminTable();
  renderLogTable();
  toast('成功导入 ' + count + ' 家单位', 's');
}

function downloadTemplate() {
  var data = [
    ['单位名称', '社平基数', '最低基数(留空用默认)', '夯实率阈值%(留空用默认)', '养老单位%', '医疗单位%', '工伤单位%', '失业单位%', '养老个人%', '医疗个人%', '失业个人%'],
    ['示例单位', 8433, '', '', 16, 8.6, 0.48, 0.5, 8, 1, 0.5]
  ];

  var wb = XLSX.utils.book_new();
  var ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [
    { wch: 35 }, { wch: 10 }, { wch: 20 }, { wch: 22 },
    { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 },
    { wch: 10 }, { wch: 10 }, { wch: 10 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, '导入模板');
  XLSX.writeFile(wb, '缴纳单位导入模板.xlsx');
  toast('模板下载完成', 's');
}

function downloadCompanyData() {
  if (!DATA || DATA.companies.length === 0) {
    toast('当前没有缴纳单位数据', 'w');
    return;
  }

  var header = ['单位名称', '社平基数', '最低基数(留空用默认)', '夯实率阈值%(留空用默认)', '养老单位%', '医疗单位%', '工伤单位%', '失业单位%', '养老个人%', '医疗个人%', '失业个人%'];
  var data = [header];

  DATA.companies.forEach(function (c) {
    data.push([
      c.name,
      c.base,
      c.minBase != null ? c.minBase : '',
      c.threshold != null ? c.threshold : '',
      c.rates.company.pension,
      c.rates.company.medical,
      c.rates.company.injury,
      c.rates.company.unemployment,
      c.rates.personal.pension,
      c.rates.personal.medical,
      c.rates.personal.unemployment
    ]);
  });

  var wb = XLSX.utils.book_new();
  var ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [
    { wch: 35 }, { wch: 10 }, { wch: 20 }, { wch: 22 },
    { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 },
    { wch: 10 }, { wch: 10 }, { wch: 10 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, '缴纳单位数据');
  XLSX.writeFile(wb, '缴纳单位数据_' + formatDate() + '.xlsx');
  toast('已导出 ' + DATA.companies.length + ' 家单位数据', 's');
}

// ========== 批量修改 ==========
var beditSelectedFields = {};
var beditFieldValues = {};

function openBatchEditModal() {
  if (selectedIds.size === 0) {
    toast('请先选择要修改的单位', 'w');
    return;
  }

  var title = document.getElementById('batchEditTitle');
  title.textContent = '批量修改（已选 ' + selectedIds.size + ' 家）';

  // 渲染字段列表
  beditSelectedFields = {};
  beditFieldValues = {};

  var fl = document.getElementById('beditFieldList');
  fl.innerHTML = BEDIT_FIELDS.map(function (f) {
    return '<div class="bedit-field-item" onclick="toggleBEField(\'' + f.key + '\', this)">' +
      '<input type="checkbox" onclick="event.stopPropagation(); toggleBEField(\'' + f.key + '\', this.parentElement)" />' +
      '<label>' + esc(f.label) + '</label></div>';
  }).join('');

  document.getElementById('bedit_values').style.display = 'none';
  document.getElementById('bedit_values').innerHTML = '';

  document.getElementById('batchEditMask').classList.add('open');
}

function closeBatchEditModal() {
  document.getElementById('batchEditMask').classList.remove('open');
  beditSelectedFields = {};
  beditFieldValues = {};
}

function toggleBEField(key, el) {
  if (beditSelectedFields[key]) {
    delete beditSelectedFields[key];
    delete beditFieldValues[key];
  } else {
    beditSelectedFields[key] = true;
    beditFieldValues[key] = '';
  }

  if (el) el.classList.toggle('selected');
  renderBEditValues();
}

function renderBEditValues() {
  var container = document.getElementById('bedit_values');
  var keys = Object.keys(beditSelectedFields);

  if (keys.length === 0) {
    container.style.display = 'none';
    return;
  }

  container.style.display = '';
  var html = '';

  keys.forEach(function (k) {
    var field = BEDIT_FIELDS.find(function (f) { return f.key === k; });
    if (!field) return;
    html += '<div class="bedit-val-row"><label>' + esc(field.label) + '</label><input type="' + field.type + '" id="bedit_' + k + '" placeholder="留空不修改" step="0.01" />';
    html += '<span class="unit">' + (field.key === 'base' || field.key === 'minBase' ? '元/月' : '%') + '</span></div>';
  });

  html += '<p style="font-size:11px;color:var(--mt);margin-top:4px">留空的字段不会被修改。</p>';
  container.innerHTML = html;
}

function applyBatchEdit() {
  var keys = Object.keys(beditSelectedFields);
  if (keys.length === 0) {
    toast('请至少勾选一个字段', 'w');
    return;
  }

  // 收集值
  var updates = {};
  var hasValue = false;

  keys.forEach(function (k) {
    var el = document.getElementById('bedit_' + k);
    if (el && el.value.trim() !== '') {
      var v = parseFloat(el.value);
      if (!isNaN(v)) {
        updates[k] = v;
        hasValue = true;
      }
    }
  });

  if (!hasValue) {
    toast('请至少为一个字段填入新值', 'w');
    return;
  }

  var count = 0;
  var names = [];
  DATA.companies.forEach(function (c) {
    if (!selectedIds.has(c.id)) return;
    count++;
    names.push(c.name);

    if (updates.base !== undefined) c.base = updates.base;
    if (updates.minBase !== undefined) c.minBase = updates.minBase;
    if (updates.threshold !== undefined) c.threshold = updates.threshold;
    if (updates.cp !== undefined) c.rates.company.pension = updates.cp;
    if (updates.cm !== undefined) c.rates.company.medical = updates.cm;
    if (updates.ci !== undefined) c.rates.company.injury = updates.ci;
    if (updates.cu !== undefined) c.rates.company.unemployment = updates.cu;
    if (updates.pp !== undefined) c.rates.personal.pension = updates.pp;
    if (updates.pm !== undefined) c.rates.personal.medical = updates.pm;
    if (updates.pu !== undefined) c.rates.personal.unemployment = updates.pu;
  });

  saveData();
  // 汇总字段描述
  var fieldLabels = [];
  keys.forEach(function (k) {
    var f = BEDIT_FIELDS.find(function (bf) { return bf.key === k; });
    if (f) fieldLabels.push(f.label);
  });
  addLog('批量修改缴纳单位', count + '家', '修改' + fieldLabels.join('、') + '，涉及' + names.slice(0, 5).join('、') + (names.length > 5 ? '等' : ''));
  closeBatchEditModal();
  renderAdminTable();
  renderLogTable();
  toast('已更新 ' + count + ' 家单位', 's');
}

// ========== 初始化 ==========
document.addEventListener('DOMContentLoaded', function () {
  loadData();
  buildCombobox();
  buildCalcSelects();
  refreshBatchSelects();
  renderBatchList();
  updateBatchBtns();

  // 设置全局事件监听
  document.getElementById('selJob').onchange = onJobChange;

  // 键盘事件：登录回车
  document.getElementById('loginPass').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') doLogin();
  });
  document.getElementById('loginResetPass').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') doLoginReset();
  });

  // 计算器回车
  document.getElementById('inputWage').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') doCalc();
  });

  // 模态框点击外部关闭
  document.getElementById('modalMask').addEventListener('click', function (e) {
    if (e.target === this) closeModal();
  });
  document.getElementById('uploadMask').addEventListener('click', function (e) {
    if (e.target === this) closeUploadModal();
  });
  document.getElementById('batchEditMask').addEventListener('click', function (e) {
    if (e.target === this) closeBatchEditModal();
  });
  document.getElementById('empUploadMask').addEventListener('click', function (e) {
    if (e.target === this) closeEmpUploadModal();
  });
  document.getElementById('loginOverlay').addEventListener('click', function (e) {
    if (e.target === this) {
      document.getElementById('loginOverlay').classList.remove('open');
      document.getElementById('loginResetArea').classList.remove('open');
      isLoginResetMode = false;
    }
  });
});
