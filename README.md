# منصة امتحانات مدرسة WE للتكنولوجيا التطبيقية

منصة امتحانات إلكترونية حقيقية، سريعة ومتجاوبة مع تابلت الطلبة، مبنية بـ **React + TypeScript + Tailwind CSS + Firebase (Auth & Firestore)** ومجانية 100%.

- **واجهة الموقع ولوحة الأدمن:** باللغة العربية (`RTL`).
- **الأسئلة والأكواد والإجابات:** باللغة الإنجليزية (`LTR`) مع صندوق عرض كود مخصص.
- **حماية حقيقية:** تسجيل دخول الأدمن محمي بـ **Firebase Authentication (Email/Password)**، وقاعدة البيانات محمية بقواعد [`firestore.rules`](./firestore.rules).
- **امتحانات مفتوحة ومغلقة:** افتح أي امتحان أو أغلقه بضغطة زر من لوحة الأدمن.
- **ترتيب عشوائي:** الأسئلة (والاختيارات لـ MCQ و Essay) تظهر بترتيب عشوائي مختلف لكل طالب.
- **أنواع الأسئلة المدعومة (تصحيح تلقائي):** `MCQ`، `True / False`، `Essay (MCQ)`، `Complete`.
- **نتائج ومراجعة فورية + تصدير Excel (CSV).**

---

## 1) التشغيل المحلي

```bash
npm install
npm run dev
```

يتصل المشروع مباشرةً بقاعدة بيانات Firebase عبر ملف `.env.local` (غير مرفوع على GitHub للحفاظ على نظافة المستودع).

---

## 2) إعداد حساب الأدمن في Firebase

1. ادخل على [Firebase Console](https://console.firebase.google.com/) وافتح المشروع `we-exam-platform-eg`.
2. من **Authentication → Sign-in method** فعّل **Email/Password**.
3. من تبويب **Users** اضغط **Add user** وأضف البريد الداخلي لحساب الأدمن (تسجيل الدخول في الموقع يطلب اسم المستخدم فقط، حيث يتحوّل `admin` تلقائياً إلى `admin@we-exam-platform.app`).
4. من **Firestore Database** تأكد من تفعيل قاعدة البيانات ونشر [`firestore.rules`](./firestore.rules).

---

## 3) الرفع المجاني على Vercel عبر GitHub

1. أنشئ مستودعاً جديداً على GitHub وارفع المشروع:
   ```bash
   git remote add origin https://github.com/<USERNAME>/<REPO>.git
   git push -u origin main
   ```
2. سجّل دخولك على [Vercel](https://vercel.com/) واختر المستودع.
3. أضف نفس الـ 6 متغيرات الموجودة في `.env.local` داخل **Environment Variables**:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
4. اضغط **Deploy**.

---

## 4) الأوامر المفيدة

- `npm run dev` — تشغيل محلي للتطوير
- `npm run build` — فحص TypeScript وبناء نسخة الإنتاج
- `npx vitest run` — تشغيل الاختبارات

---

جميع الحقوق محفوظة — **Eng/Abanoub Wagih - 01012348828**
