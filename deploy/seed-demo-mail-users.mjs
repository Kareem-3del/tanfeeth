#!/usr/bin/env node
/**
 * حسابات تجربة «بريدي» (FR-HM-030): ثلاثة مستخدمين بريدُ دخولهم على نطاق
 * tanfeeth.sa، فيعرف الخادمُ مزوّدَ بريدهم (Hostinger) من النطاق ويقترح ربطَه
 * أول ما يفتحون «بريدي» — ولا يبقى عليهم إلا كلمةُ مرور بريدهم.
 *
 *   API=https://staging-api.tanfeeth.io/api EMAIL=admin@example.com PASSWORD=... \
 *   node deploy/seed-demo-mail-users.mjs
 *
 * ما يُزرع (عبر الـAPI، يُعاد تشغيله بأمان):
 *  - bandar@ و mustafa@ و atiyah@tanfeeth.sa، في أول إدارةٍ فعّالة (الخادم يرفض
 *    حسابًا بلا إدارة)، وبأدوار حساب EMAIL نفسها ليجرّبوا المنصة كلها.
 *  - كلمةُ المرور `DEMO_PASSWORD` (الافتراضيُّ أدناه). الخادمُ يشترط ٨ أحرف
 *    فيها حرف كبير وصغير ورقم ورمز، فكلمةٌ مثل «secret» مرفوضة.
 *
 * ما لا يُزرع: كلمةُ مرور البريد. يكتبها صاحبُ الصندوق في نافذة «ربط البريد»
 * فتُحفظ مختومة. و mustafa@ اسمٌ مستعار لصندوق ceo@ عند Hostinger، فيدخل
 * بعنوان ceo@ («اربط بريدا آخر»)؛ و atiyah@ يحتاج صندوقًا أو اسمًا مستعارًا عند
 * المزوّد قبل أن يُربط.
 */

const API = process.env.API ?? 'http://localhost:3000/api';
const EMAIL = process.env.EMAIL;
const PASSWORD = process.env.PASSWORD;
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'Demo@2026x';

if (!EMAIL || !PASSWORD) {
  console.error('حدّد EMAIL و PASSWORD لحسابٍ يملك users.manage و roles.manage.');
  process.exit(1);
}

const USERS = [
  { email: 'bandar@tanfeeth.sa', fullName: 'بندر', title: 'تجربة المنصة' },
  { email: 'mustafa@tanfeeth.sa', fullName: 'مصطفى', title: 'الرئيس التنفيذي' },
  { email: 'atiyah@tanfeeth.sa', fullName: 'عطية', title: 'تجربة المنصة' },
];

let token = '';

const call = async (method, path, body) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const err = new Error(`${method} ${path} → ${res.status}: ${Array.isArray(data?.message) ? data.message.join('، ') : data?.message ?? res.statusText}`);
    err.status = res.status;
    throw err;
  }
  return data;
};

const findUser = async (email) => (await call('GET', `/users?search=${encodeURIComponent(email)}&pageSize=5`)).items.find((u) => u.email === email);

const main = async () => {
  const session = await call('POST', '/auth/login', { email: EMAIL, password: PASSWORD });
  token = session.tokens.accessToken;

  const departmentId = (await call('GET', '/departments?status=active')).items?.[0]?.id ?? null;
  if (!departmentId) throw new Error('لا إدارة فعّالة على هذه البيئة — أنشئ إدارةً أولًا.');

  const admin = await call('GET', `/users/${session.user.id}`);
  const adminRoleIds = admin.roleIds ?? [];
  if (adminRoleIds.length === 0) console.warn('حساب EMAIL بلا أدوار ظاهرة — تُنشأ الحسابات بلا أدوار.');

  for (const spec of USERS) {
    let user = await findUser(spec.email);
    if (!user) {
      await call('POST', '/users', { ...spec, password: DEMO_PASSWORD, departmentId });
      user = await findUser(spec.email);
      console.log(`أُنشئ ${spec.email}`);
    } else {
      console.log(`موجود ${spec.email}`);
    }
    const have = new Set(user.roleIds ?? []);
    for (const roleId of adminRoleIds) {
      if (have.has(roleId)) continue;
      try {
        await call('POST', `/users/${user.id}/roles`, { roleId });
      } catch (err) {
        /* 409 = الدور عنده، أو فصلُ المهام يمنع اجتماعه بدورٍ آخر؛ يُذكر ولا يوقف الزرع. */
        if (err.status !== 409) throw err;
        console.warn(`  لم يُسند دورٌ لـ${spec.email}: ${err.message}`);
      }
    }
    token = '';
    const own = await call('POST', '/auth/login', { email: spec.email, password: DEMO_PASSWORD }).catch((err) => ({ error: err.message }));
    if (own.error) {
      console.warn(`  تعذر دخول ${spec.email} بكلمة DEMO_PASSWORD (قد تكون كلمته غُيّرت): ${own.error}`);
    } else {
      token = own.tokens.accessToken;
      const box = await call('GET', '/mailbox');
      console.log(`  بريدي: ${box.linked ? `مربوط بـ${box.account.email}` : box.suggestion ? `يُقترح ${box.suggestion.email} على ${box.suggestion.label}` : 'لا اقتراح'}`);
    }
    token = session.tokens.accessToken;
  }
};

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
