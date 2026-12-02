# فحص شامل لمستودع TempVoice/Documentation وخطة معالجته

## الملخص التنفيذي

مستودع **TempVoice/Documentation** هو مستودع توثيق عام موجّه أساسًا إلى **المستخدم النهائي لمنتج TempVoice**، وليس إلى المساهمين أو المطورين أو القائمين على تشغيل المشروع. يتضح ذلك من صفحة الترحيب، ومسار **Quickstart** الذي يركز على دعوة البوت إلى Discord وتشغيل `/setup`، ومن شجرة التنقل التي تتمحور حول إعداد القنوات المؤقتة، أوامر `/voice`، الأسئلة الشائعة، Premium، واستكشاف الأعطال. كما أن الصفحة الرئيسية للمستودع لا تعرض وصفًا للمستودع أو موقعًا أو Topics على مستوى GitHub، بينما يقتصر الجذر المرئي على `.gitbook/`, والمجلدات التوثيقية، و`README.md`, و`SUMMARY.md`.

بالمقارنة مع أفضل ممارسات المستودعات المفتوحة المصدر على GitHub، توجد فجوات جوهرية عالية الأولوية: **لا يوجد `LICENSE`، ولا `CONTRIBUTING.md`، ولا `CODE_OF_CONDUCT.md`، ولا `SECURITY.md`، ولا `SUPPORT.md`، ولا `CHANGELOG.md`، ولا مجلد `.github/` ظاهر يحوي قوالب القضايا وطلبات السحب أو `CODEOWNERS` أو سير عمل CI**. كما أن صفحة Releases تشير إلى عدم وجود أي إصدارات منشورة، وصفحة Actions تعرض حالة الإعداد العامة لـ GitHub Actions بدلًا من عرض مسارات عمل خاصة بالمستودع. وهذا يجعل المستودع، بصورته الحالية، أقرب إلى **مركز مساعدة منتج** منه إلى **مستودع توثيق مفتوح المصدر ناضج**.

حتى داخل التوثيق نفسه، توجد عناصر ناقصة أو ناقصة جدًا على مستوى الملف. فعدد من صفحات الفهارس/الأقسام عبارة عن عنوان فقط أو عنوان مع سطر وصفي قصير جدًا، مثل `settings/overview/README.md`، و`settings/permissions/README.md`، و`settings/moderation/README.md`، و`settings/others/README.md`، و`commands/voice/user/README.md`. وفي صفحات أخرى، تعتمد الشروحات على لقطات شاشة أو صور دون نص بديل كافٍ، أو على جملة أو جملتين من دون أمثلة تشغيلية أو قيود أو حالات فشل شائعة. هذا يخلق مشكلة جودة، ومشكلة وصول Accessibility، ومشكلة صيانة وتوسّع مستقبلية.

الخلاصة العملية: إذا كان الهدف هو تحويل هذا المستودع إلى **مرجع توثيق احترافي قابل للمساهمة، وقابل للمراجعة الآلية، وصالح للاعتماد كمستودع مفتوح المصدر**، فالأولوية ليست “إضافة المزيد من الصفحات أولًا”، بل **إرساء طبقة المستودع الأساسية**: الترخيص، المساهمة، مدونة السلوك، الأمن، الدعم، الحوكمة الخفيفة، القوالب، فحوصات الجودة الآلية، ثم توسيع الصفحات الهيكلية الناقصة، ثم معالجة الوصول والترجمة والإصدارات. هذا الترتيب متسق مع ملفات “صحة المجتمع” التي يدعمها GitHub، ومع دور README، ومع أفضل ممارسات الترخيص والإصدارات وGitHub Actions.

## منهجية الفحص وحدوده

اعتمد هذا الفحص على **مصدرين أساسيين**: محتوى المستودع نفسه على GitHub، ومرجعيات رسمية/معيارية لأفضل الممارسات في GitHub والتوثيق التقني. في جانب المستودع، تمت مراجعة صفحة الجذر، وملف `SUMMARY.md`، وبنية المجلدات الأساسية، ومجموعة ممثلة من ملفات Markdown الخام، خصوصًا ملفات البدء، الأوامر، الإعدادات، الترجمة، الأسئلة الشائعة، واستكشاف الأعطال، إضافة إلى صفحة Actions. وفي جانب المقارنة، استُخدمت وثائق GitHub الرسمية الخاصة بـ README وملفات community health و`CODEOWNERS` وTemplates وSecurity وSupport وReleases وActions، مع مرجعيات معيارية لـ Keep a Changelog وSemVer وOpenAPI وWCAG، وإرشادات أسلوبية من Google وMicrosoft، وإرشادات Crowdin/W3C للترجمة والتدويل.

يوجد حدّ مهم هنا: المستودع الظاهر هو **مستودع توثيق** وليس مستودع الكود الأساسي للمنتج. لذلك، حين أقارن عناصر مثل “API docs” أو “tests” أو “CI/CD”، فأنا أقيمها من زاويتين:  
أولًا، **هل يوجد في هذا المستودع ما يوضّحها أو ينفيها صراحة؟**  
ثانيًا، **هل توجد أدوات جودة ملائمة لمستودع توثيق** مثل linting، فحص الروابط، التدقيق الإملائي، والتحقق من سير العمل؟  
بمعنى آخر: غياب “اختبارات تطبيق” داخل مستودع توثيق ليس فشلًا بحد ذاته، لكن غياب **اختبارات جودة التوثيق** وغياب **وثيقة تشرح ما هو خارج النطاق** هو فجوة حقيقية.

كما أن GitHub يدعم استخدام **ملفات صحة مجتمع افتراضية على مستوى المنظمة**، لكن هذا الفحص يقيّم **المحتوى الموجود داخل المستودع نفسه** كما يظهر في الشجرة والمحتوى الخام. لذلك، حين أقول إن `CONTRIBUTING.md` أو `CODE_OF_CONDUCT.md` أو `SECURITY.md` “مفقودة”، فالمقصود أنها **غير موجودة محليًا داخل هذا المستودع** حسب الشجرة المرئية التي تمت مراجعتها.

## مراجعة بنية المستودع ومحتواه

من واقع الجذر المرئي وملف `SUMMARY.md`، بنية المستودع واضحة ومنظمة موضوعيًا، لكنها **متمحورة حول التنقل في التوثيق النهائي** أكثر من تمحورها حول تشغيل المستودع وصيانته. التنظيم الحالي يشمل أقسام: البدء السريع، إعداد القنوات المؤقتة، التحكم فيها، Premium، الأسئلة الشائعة، استكشاف الأعطال، والمساهمة في الترجمة. هذه البنية جيدة كمخطط معلوماتي للمستخدم النهائي، وتوحي أيضًا بأن التوثيق يُدار بأسلوب قريب من GitBook بسبب وجود `.gitbook/assets` وصياغات GitBook مثل `{% hint %}` و`{% embed %}` ووجود `SUMMARY.md`.

```mermaid
graph TD
  ROOT["/"]
  ROOT --> README["README.md"]
  ROOT --> SUMMARY["SUMMARY.md"]
  ROOT --> GITBOOK[".gitbook/assets/"]
  ROOT --> GS["getting-started/"]
  ROOT --> CMD["commands/"]
  ROOT --> SET["settings/"]
  ROOT --> FAQ["faq/"]
  ROOT --> PREM["premium/"]
  ROOT --> TROUBLE["troubleshooting/"]
  ROOT --> CONTRIB["contribute/"]

  GS --> SETUP["setup.md"]

  CMD --> INTERFACE["interface.md"]
  CMD --> FIND["find.md"]
  CMD --> JOIN["join.md"]
  CMD --> VOICE["voice/"]

  VOICE --> VREADME["README.md"]
  VOICE --> VUSER["user/"]
  VOICE --> VNAME["name.md"]
  VOICE --> VLIMIT["limit.md"]
  VOICE --> VWAIT["waiting.md"]
  VOICE --> VPRIV["privacy.md"]
  VOICE --> VTHREAD["thread.md"]

  VUSER --> UREADME["README.md"]
  VUSER --> UTRUST["trust.md"]
  VUSER --> UUNTRUST["untrust.md"]
  VUSER --> UBLOCK["block.md"]
  VUSER --> UUNBLOCK["unblock.md"]
  VUSER --> UINVITE["invite.md"]
  VUSER --> UKICK["kick.md"]

  SET --> OVR["overview/"]
  SET --> PERM["permissions/"]
  SET --> MOD["moderation/"]
  SET --> OTH["others/"]

  FAQ --> PH["placeholders/"]
  FAQ --> SYNC["sync-permissions/"]
  FAQ --> LANG["language.md"]
  FAQ --> MEMBER["member-roles.md"]

  PREM --> ACT["activate-premium.md"]
  PREM --> BRAND["your-own-bot.md"]
  PREM --> CUSTOM["customize-interface.md"]

  TROUBLE --> NOTWORK["tempvoice-not-working.md"]
  TROUBLE --> EMPTY["empty-channels.md"]

  CONTRIB --> TRANS["translate.md"]
```

على مستوى المحتوى، نجد أن `README.md` الحالي يعرّف المنتج بإيجاز، يشرح فكرة “Temporary Channel”، ويربط بالأوامر وواجهة الاستخدام، لكنه لا يعرّف **المستودع نفسه** ولا طريقة العمل عليه. و`getting-started/setup.md` يشرح دعوة البوت إلى Discord وتشغيل `/setup` وتعريف Creator Channel وInterface Message، أي أنه **Onboarding للمنتج** وليس **Onboarding للمساهم أو الكاتب التقني** داخل هذا المستودع. كما أن `contribute/translate.md` يقتصر على المساهمة عبر Crowdin، ما يعني أن “المساهمة” حاليًا مساوية تقريبًا لـ “الترجمة”، وليست سياسة مساهمة عامة في الوثائق أو الجودة أو التحرير أو المراجعة.

الأقسام الداخلية تغطي نطاقًا وظيفيًا واسعًا للمنتج نفسه. هناك شجرة غنية لإعدادات القنوات المؤقتة ضمن `settings/overview`, `settings/permissions`, `settings/moderation`, و`settings/others`، إضافة إلى أوامر `/voice` وأوامر فرعية خاصة بالمستخدم، وقسم FAQ واسع يتضمن Placeholders وSync Permissions ولغة الاستخدام وقيود cooldown وغيرها. من حيث **الاتساع الموضوعي**، هذا جيد جدًا؛ أما من حيث **عمق كل صفحة**، فالمستوى غير متوازن.

المشكلة الكبرى هي أن عددًا ملحوظًا من الصفحات الهيكلية يكاد يكون فارغًا. `settings/overview/README.md` لا يحتوي إلا على عنوان “Overview”، و`settings/permissions/README.md` لا يحتوي إلا على عنوان “Permissions”، و`settings/moderation/README.md` يحتوي على عنوان فقط، وكذلك `settings/others/README.md`. الأمر نفسه يتكرر مع `commands/voice/user/README.md` الذي لا يقدم أي مقدمة حقيقية حول مجموعة أوامر المستخدم. هذه الصفحات ينبغي أن تكون **صفحات مدخلية تربط المفاهيم، وتشرح متى أستخدم هذا القسم، وما علاقته بالأقسام الأخرى، وما الحالات الشائعة**، لكنها ليست كذلك الآن.

بعض الصفحات الفردية نفسها مقتضبة للغاية. `settings/permissions/sync.md` مثلًا لا يشرح إلا مكان الخيار في الـ Dashboard مع تلميح قصير ورابط داخلي؛ و`commands/voice/name.md` يحتوي على عنوان ووصف قصير وحقلي “Before/After” من دون تفاصيل عن القيود على الاسم، أو أمثلة واقعية، أو حالات فشل، أو علاقة هذه العملية بالإعداد الافتراضي؛ و`commands/voice/waiting.md` يصف الفكرة ويربطها باتفاق تصويت Top.gg/Premium لكنه لا يقدم مسار استخدام كامل أو سيناريوهات قبول/رفض أو شجرة صلاحيات. هذه صفحات صالحة كنقاط مساعدة سريعة، لكنها ليست مرجعًا غنيًا.

في المقابل، هناك جوانب إيجابية يجب الحفاظ عليها. الهيكل العام قابل للتصفح، وملف `SUMMARY.md` يعطي خارطة واضحة للمحتوى، وملفات مثل `troubleshooting/tempvoice-not-working.md` و`premium/your-own-bot.md` تقدم سياقًا عمليًا حول التشغيل والمشكلات الشائعة وخيارات الخدمة المدفوعة، و`contribute/translate.md` يثبت وجود تفكير في التدويل. المشكلة إذن ليست انعدام المحتوى، بل **عدم اكتمال طبقة المستودع المفتوح المصدر وضعف اتساق العمق التحريري بين الصفحات**.

## المقارنة مع أفضل الممارسات وتحديد الفجوات

الجدول التالي يلخص مقارنة المستودع الحالي مع العناصر التي تعتبرها GitHub والممارسات الشائعة ضرورية أو عالية القيمة في المستودعات المفتوحة المصدر:

| المجال                  | الوضع الحالي                                                                                                         | التقييم           | لماذا هذه فجوة                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| README                  | موجود، لكنه يعرّف المنتج لا المستودع، ولا يشرح الغرض من الريبو أو طريقة العمل عليه أو الترخيص أو المساهمة.           | ناقص              | GitHub ينص على أن README يجب أن يشرح لماذا المشروع مفيد وكيف يمكن استخدامه. هنا الاستخدام موضح للمنتج، لا للمستودع نفسه. |
| CONTRIBUTING            | لا يوجد `CONTRIBUTING.md` محليًا؛ الموجود فقط `contribute/translate.md` الخاص بـ Crowdin.                            | مفقود             | GitHub يدعم ملفات community health مثل CONTRIBUTING وCODE_OF_CONDUCT لتوجيه المساهمة وتوحيدها.                           |
| CODE_OF_CONDUCT         | غير ظاهر في الجذر أو ضمن `.github/`.                                                                                 | مفقود             | غياب مدونة السلوك يضعف وضوح توقعات السلوك وإدارة المجتمع. GitHub يعاملها كملف صحة مجتمع أساسي.                           |
| LICENSE                 | غير ظاهر في الجذر، وصفحة المستودع لا تعرض License.                                                                   | مفقود وحرج        | GitHub يوضح أن المشروع لكي يكون مفتوح المصدر بحق يجب أن يحمل ترخيصًا يتيح الاستخدام والتعديل والتوزيع.                   |
| CHANGELOG               | غير ظاهر في الجذر، ولا توجد إصدارات منشورة.                                                                          | مفقود             | Keep a Changelog يوصي بسجل تغييرات منظم زمنيًا، وGitHub Releases تبني فوق tags/releases لتوصيل التغييرات للمستخدمين.     |
| Releases / Versioning   | لا توجد Releases منشورة، ولا سياسة إصدار موثقة، ولا ربط بين الوثائق وإصدار المنتج.                                   | مفقود             | SemVer يربط بين الإصدارات وواجهة الاستخدام العامة، والوثائق بلا سياسة إصدار تصبح غامضة عند تغير المنتج.                  |
| API docs                | لا يظهر أي قسم API أو OpenAPI في الشجرة أو SUMMARY.                                                                  | مفقود أو غير معلن | إذا لم توجد API عامة، يجب التصريح بذلك لتجنب الالتباس. وإذا وجدت، فالمرجع القياسي هو OpenAPI أو مرجع منظم مماثل.         |
| Architecture            | لا توجد وثائق عن معمارية المنتج، نموذج الصلاحيات، تدفق الإنشاء/الحذف، أو حدود Premium والعامة.                       | مفقود             | التوثيق الحالي وظيفي-سطحي؛ يفتقد إلى “كيف يعمل النظام” و“لماذا” التي يحتاجها المساهمون والداعمون الفنيون.                |
| Setup for contributors  | `setup.md` يشرح إعداد المنتج للمستخدم النهائي فقط.                                                                   | مفقود             | لا يوجد شرح لتشغيل التوثيق محليًا، مراجعة الروابط، بناء النسخة، أو تحديث الصور/التنقل.                                   |
| Examples / Tutorials    | أمثلة الاستخدام محدودة وغير ممنهجة، ولا توجد “how-to” workflows مكتملة للمهام الشائعة.                               | ناقص              | المستندات الجيدة توازن بين المرجع السريع، الشرح المفاهيمي، والإجراءات خطوة بخطوة.                                        |
| Tests / Quality gates   | لا تظهر أي فحوصات جودة أو تعريف لآلية التحقق من المستندات. وصفحة Actions تعرض إعدادًا عامًا فارغًا.                  | مفقود             | GitHub Actions مخصص لبناء واختبار ونشر المحتوى، وفي مستودعات التوثيق يشمل linting والروابط والإملاء وCI.                 |
| Security policy         | لا يوجد `SECURITY.md` ظاهر.                                                                                          | مفقود             | GitHub يوصي بإضافة SECURITY.md لشرح الإصدارات المدعومة وكيفية الإبلاغ عن الثغرات.                                        |
| Support policy          | يوجد رابط Discord في README، لكن لا يوجد `SUPPORT.md` يعرضه داخل تدفق GitHub.                                        | ناقص              | `SUPPORT.md` يجعل قناة الدعم الرسمية واضحة عند فتح القضايا ويقلل القضايا غير المناسبة.                                   |
| Issue / PR templates    | لا يظهر `.github/ISSUE_TEMPLATE/` ولا `PULL_REQUEST_TEMPLATE.md`.                                                    | مفقود             | GitHub يدعم القوالب لتوحيد البيانات المطلوبة وتحسين جودة البلاغات والمراجعات.                                            |
| CODEOWNERS / governance | لا يظهر `CODEOWNERS` أو `MAINTAINERS.md` أو `GOVERNANCE.md`.                                                         | مفقود             | `CODEOWNERS` يحدد المسؤوليات ويسمح بفرض مراجعات من المالكين مع branch protection.                                        |
| Localization            | يوجد مسار ترجمة عبر Crowdin وتغيير لغة المنتج، لكن لا توجد سياسة لغة المصدر، glossary، locale matrix، أو QA للترجمة. | جزئي              | Crowdin نفسه يبرز أهمية Translation Memory وGlossary، كما توصي Google بالكتابة القابلة للترجمة والاصطلاح المتسق.         |
| Accessibility           | توجد صور بعلامات alt فارغة (`![]`) وخطوات تعتمد على لقطة شاشة بدل نص بديل وصفي.                                      | ناقص وحقيقي       | WCAG يوصي ببدائل نصية وبجعل المحتوى قابلًا للفهم دون الاعتماد على الوسائط البصرية وحدها.                                 |
| أسلوب الكتابة           | الأسلوب الحالي مفهوم، لكنه غير موحّد بما يكفي في الصياغة والعمق، ولا تظهر سياسة تحرير موثقة.                         | ناقص              | Google وMicrosoft يوصيان بوضوح الأسلوب، المخاطبة بصيغة “أنت”، الصوت الفعّال، والاتساق المصطلحي.                          |

هناك أيضًا فجوات **على مستوى الملف نفسه** داخل المحتوى الحالي، لا يكفي علاجها بإضافة ملفات root فقط:

| الملف                               | الحالة الحالية                           | الأثر                                                                     |
| ----------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------- |
| `settings/overview/README.md`       | عنوان فقط.                               | يفقد القارئ صفحة دخول تشرح القسم وعلاقته بباقي الإعدادات.                 |
| `settings/permissions/README.md`    | عنوان فقط.                               | يمنع بناء نموذج ذهني واضح للصلاحيات.                                      |
| `settings/moderation/README.md`     | عنوان فقط.                               | يضعف فهم سياسات التقييد والسجل والفلترة.                                  |
| `settings/others/README.md`         | عنوان فقط.                               | يحول القسم إلى تجميع غير موضح بدل أن يكون فصلًا مفهومًا.                  |
| `commands/voice/user/README.md`     | عنوان فقط.                               | لا يوجد مدخل يشرح فلسفة أوامر المستخدم الفرعية وحدودها.                   |
| `commands/voice/README.md`          | وصف قصير جدًا وصورة داخل hint.           | لا يشرح بنية الأمر `/voice` أو جدول الأوامر أو متطلبات الصلاحية بالتفصيل. |
| `settings/permissions/sync.md`      | سطران تقريبًا مع رابط داخلي.             | لا يكفي لشرح منطق المزامنة أو آثارها الجانبية.                            |
| `commands/voice/name.md`            | تعريف قصير وحقلا Before/After دون تفصيل. | مرجع ضعيف لليودج كيسز والقيود العملية.                                    |
| `commands/voice/waiting.md`         | شرح فكري مختصر + تلميح Premium/Top.gg.   | يحتاج سيناريوهات، صلاحيات، وتجارب فشل.                                    |
| `troubleshooting/empty-channels.md` | يعتمد جزئيًا على صور من دون alt وصفي.    | فجوة وصول وجودة تحرير.                                                    |

من حيث الأولوية/الجهد، هذه هي مصفوفة القرار التي أوصي بها لكودكس والتنفيذ:

| الأولوية | بنود التنفيذ                                                                                                               | الأثر            | الجهد          |
| -------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------- | -------------- |
| فوري     | `LICENSE`, `README` شامل للمستودع، `CONTRIBUTING.md`, `SECURITY.md`, `SUPPORT.md`, قوالب Issues/PR، `CODEOWNERS`, CI أساسي | عالٍ جدًا        | صغير إلى متوسط |
| عالٍ     | `CHANGELOG.md`, سياسة SemVer/Releases، توسيع صفحات الأقسام الفارغة، دليل محلي لصيانة التوثيق                               | عالٍ             | متوسط          |
| متوسط    | وثائق المعمارية، Glossary، سياسة الترجمة، تحسينات الوصول، فحص الصور والنصوص البديلة                                        | متوسط إلى عالٍ   | متوسط          |
| مشروط    | توثيق API / `openapi.yaml` أو وثيقة “لا توجد API عامة حاليًا”                                                              | يختلف حسب المنتج | صغير إلى متوسط |

## خطة المعالجة القابلة للتطبيق مباشرة بواسطة Codex

الجدول التالي هو **خطة تنفيذ عملية** يمكن لـ Codex تطبيقها مباشرة. صممتها بحيث تكون قابلة للتنفيذ على مستوى الملفات، مع محتوى مقترح، ومعايير قبول، وتقدير ساعات، وأولوية واضحة.

| المهمة                               | الملفات                                                                                                                                                                                    | التعديل المطلوب                                                                                                           | مقتطف/قالب دقيق                                                                                                                                                                            | معايير القبول                                                                                                  | الساعات | الأولوية   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------: | ---------- |
| إصلاح README على مستوى المستودع      | `README.md`                                                                                                                                                                                | استبدال الصفحة الحالية أو جعلها “Landing + Repo Guide” بدل كونها ترحيبًا فقط                                              | أضف أقسام: `## What this repository is`, `## Audience`, `## Repository structure`, `## Local authoring workflow`, `## Contributing`, `## Support`, `## License`, `## Documentation status` | README يشرح المستودع نفسه ويشير إلى CONTRIBUTING/SECURITY/SUPPORT/LICENSE ويظل محافظًا على روابط البدء الحالية |       8 | فوري       |
| إضافة دليل مساهمة حقيقي              | `CONTRIBUTING.md`                                                                                                                                                                          | إنشاء ملف GitHub-recognized للمساهمة التحريرية والتقنية                                                                   | أقسام: `Ways to contribute`, `How to propose changes`, `Writing standards`, `Screenshots and alt text`, `Localization rules`, `Review checklist`, `Branch naming`, `Commit convention`     | الملف ظاهر في GitHub ويُربط من README وPR template                                                             |       6 | فوري       |
| إضافة مدونة سلوك                     | `CODE_OF_CONDUCT.md`                                                                                                                                                                       | اعتماد نسخة مختصرة من Contributor Covenant أو سياسة داخلية واضحة                                                          | أقسام: `Our standards`, `Unacceptable behavior`, `Enforcement`, `Reporting`                                                                                                                | وجود سياسة سلوك واضحة وروابط تواصل للتبليغ                                                                     |       3 | فوري       |
| إضافة ترخيص                          | `LICENSE`                                                                                                                                                                                  | اختيار ترخيص واضح للمحتوى                                                                                                 | إذا كان المقصود توثيق فقط: ابدأ بـ `MIT` للمحتوى البرمجي/هيكل الملفات أو `CC BY 4.0` للمحتوى التوثيقي، بحسب قرار الفريق                                                                    | GitHub يتعرف على الملف كترخيص                                                                                  |       1 | فوري جدًا  |
| إضافة سجل تغييرات وسياسة إصدار       | `CHANGELOG.md`, `docs/reference/versioning.md`, `.github/release.yml`                                                                                                                      | إضافة Changelog منظم + سياسة SemVer + قالب Notes                                                                          | ابدأ بـ `## [Unreleased]` ثم `## [0.1.0] - YYYY-MM-DD` مع أقسام `Added/Changed/Fixed`                                                                                                      | يوجد سجل تغييرات قابل للتحديث، وسياسة إصدار موثقة، وربط بالإصدارات                                             |       6 | عالٍ       |
| الأمن والدعم والملكية                | `SECURITY.md`, `SUPPORT.md`, `.github/CODEOWNERS`, `MAINTAINERS.md`, `GOVERNANCE.md`                                                                                                       | إضافة ملفات الحوكمة الخفيفة                                                                                               | `SECURITY.md`: كيف نبلغ، SLA مبدئي، ما النطاق. `SUPPORT.md`: Discord/Email/Issue types. `CODEOWNERS`: مالكو المسارات. `MAINTAINERS.md`: الأدوار. `GOVERNANCE.md`: آلية القرار              | الدعم والأمن واضحان، والملكية معرّفة، ويمكن ربطها بـ branch protection                                         |       7 | فوري       |
| قوالب القضايا وطلبات السحب           | `.github/ISSUE_TEMPLATE/bug.yml`, `.github/ISSUE_TEMPLATE/docs-request.yml`, `.github/ISSUE_TEMPLATE/config.yml`, `.github/pull_request_template.md`                                       | فرض بيانات موحدة للبلاغات والمراجعات                                                                                      | في PR template أضف: `What changed`, `Why`, `Screenshots`, `Links checked`, `Accessibility`, `Checklist`                                                                                    | البلاغات والـ PRs تُفتح بقوالب موحدة                                                                           |       4 | فوري       |
| CI لجودة التوثيق                     | `.github/workflows/docs-quality.yml`                                                                                                                                                       | إنشاء Workflow لفحص Markdown والروابط والإملاء وسير العمل                                                                 | Jobs: `markdownlint`, `links`, `spelling`, `workflows`, و`prose` اختياري                                                                                                                   | يعمل على `pull_request` و`push`, ويفشل عند الروابط المكسورة أو مخالفات lint                                    |      10 | فوري جدًا  |
| ملفات إعداد اللنترات                 | `.markdownlint-cli2.jsonc`, `.lycheeignore`, `cspell.json`, `.vale.ini`, `styles/TempVoice/*.yml`                                                                                          | إعدادات جاهزة للتشغيل بدون ضوضاء عالية                                                                                    | أمثلة أدناه في قسم CI                                                                                                                                                                      | يستطيع أي مساهم تشغيل checks محليًا أو عبر CI دون إعداد معقد                                                   |       4 | عالٍ       |
| دليل التشغيل المحلي وصيانة التوثيق   | `docs/LOCAL_DEVELOPMENT.md`, `docs/MAINTAINING.md`                                                                                                                                         | شرح كيف يحرر الفريق التوثيق، يشغل اللنترات، ويحدّث الصور والتنقل                                                          | أقسام: `Prerequisites`, `Preview`, `Run checks`, `Update SUMMARY`, `Image policy`                                                                                                          | مساهم جديد يتمكن من تعديل المستودع وفحصه خلال 15 دقيقة                                                         |       6 | عالٍ       |
| توسيع صفحات الأقسام الفارغة          | `settings/overview/README.md`, `settings/permissions/README.md`, `settings/moderation/README.md`, `settings/others/README.md`, `commands/voice/user/README.md`, `commands/voice/README.md` | تحويلها من عناوين إلى صفحات مدخلية حقيقية                                                                                 | أضف لكل صفحة: `What this section covers`, `When to use it`, `Common tasks`, `Related pages`, `Typical mistakes`                                                                            | تختفي الصفحات الفارغة؛ كل صفحة مدخلية تحتوي 300–700 كلمة وروابط داخلية واضحة                                   |       8 | عالٍ جدًا  |
| وثائق المعمارية والمفاهيم            | `docs/architecture/overview.md`, `docs/architecture/channel-lifecycle.md`, `docs/reference/permissions-model.md`, `docs/reference/glossary.md`                                             | إضافة طبقة “كيف يعمل النظام”                                                                                              | Mermaid لتدفق: Creator Channel → Temp Channel → Owner Controls → Cleanup                                                                                                                   | وجود نظرة معمارية ومفاهيم ثابتة للمصطلحات والصلاحيات                                                           |       9 | متوسط/عالٍ |
| تحسين الوصول Accessibility           | تعديل ملفات الأوامر والأعطال والـ READMEات الحالية                                                                                                                                         | استبدال `![]` بنصوص بديلة وصفية، وعدم جعل الصورة المصدر الوحيد للمعلومة                                                   | مثال: `![واجهة /voice تُظهر شرط استخدام Use Application Command]` بدل `![]`                                                                                                                | لا توجد صور جديدة بلا alt، والخطوات قابلة للفهم دون الصورة وحدها                                               |       8 | عالٍ       |
| سياسة ترجمة وتدويل                   | `docs/localization/README.md`, `docs/localization/glossary.md`, `docs/localization/locale-matrix.md`                                                                                       | توثيق اللغة المصدر، المصطلحات، آلية Crowdin، مراجعة QA، وأسماء اللغات/الـ locale                                          | أقسام: `Source language`, `Supported locales`, `Glossary`, `TM`, `Review flow`, `Fallback behavior`                                                                                        | الترجمة لم تعد مجرد “رابط Crowdin”، بل عملية موثقة يمكن إدارتها                                                |       6 | متوسط      |
| توثيق API أو نفيه صراحة              | `docs/reference/api.md`, `openapi.yaml` اختياري                                                                                                                                            | إذا لا توجد API عامة: وثيقة صريحة بذلك. إذا توجد: OpenAPI starter                                                         | ابدأ بـ: `TempVoice does not currently expose a public REST or webhook API...` أو وفر `openapi: 3.1.0` skeleton                                                                            | يزول الغموض: يوجد مرجع API أو يوجد تصريح بعدم وجود API عامة                                                    |       4 | مشروط      |
| أمثلة تشغيلية واختبارات قبول توثيقية | `docs/tutorials/*.md`, `docs/checklists/release-checklist.md`                                                                                                                              | إضافة How-to workflows مركزة: “إعداد Creator جديد”، “إصلاح مشكلة صلاحيات”، “تمكين Waiting Room”، “إعداد Permissions Sync” | كل tutorial: `Goal`, `Prerequisites`, `Steps`, `Expected result`, `Troubleshooting`                                                                                                        | توجد 3–5 أدلة عملية قابلة للاتباع من البداية للنهاية                                                           |       4 | متوسط      |

**إجمالي الساعات المقدّرة: 90 ساعة.**

### برومبت جاهز لـ Codex

```text
Act as a senior technical writer + docs engineer working inside the TempVoice/Documentation repository.

Primary goal:
Turn this repository from an end-user help center into a maintainable open-source documentation repository with proper repository health files, governance, CI checks, accessibility, localization guidance, and section-level documentation depth.

Constraints:
- Preserve all existing end-user documentation paths whenever possible.
- Do not break existing relative links without adding redirects or updating SUMMARY.md.
- Keep existing product-facing docs, but add repository-facing docs and missing operational docs.
- Prefer GitHub-recognized filenames and paths.
- Keep the writing style concise, task-oriented, and consistent.
- Add bilingual starter files where explicitly requested.
- Avoid deleting existing content unless replacing it with richer equivalent content.

Execute the following tasks in order:
1. Rewrite root README.md so it explains the repository itself, audience, structure, support, license, contribution flow, and local quality checks.
2. Add CONTRIBUTING.md, CODE_OF_CONDUCT.md, LICENSE, SECURITY.md, SUPPORT.md, MAINTAINERS.md, GOVERNANCE.md.
3. Add .github/CODEOWNERS.
4. Add issue forms and pull request template under .github/.
5. Add CHANGELOG.md plus docs/reference/versioning.md and a minimal .github/release.yml.
6. Add docs/LOCAL_DEVELOPMENT.md and docs/MAINTAINING.md.
7. Expand these skeletal pages into real section overviews:
   - settings/overview/README.md
   - settings/permissions/README.md
   - settings/moderation/README.md
   - settings/others/README.md
   - commands/voice/README.md
   - commands/voice/user/README.md
8. Add docs/architecture/overview.md, docs/architecture/channel-lifecycle.md, docs/reference/permissions-model.md, docs/reference/glossary.md.
9. Add docs/localization/README.md, docs/localization/glossary.md, docs/localization/locale-matrix.md.
10. Add docs/reference/api.md. If there is no public API, explicitly state that and provide a future OpenAPI placeholder section.
11. Add docs/tutorials/ with at least 3 task-focused tutorials.
12. Add CI workflow .github/workflows/docs-quality.yml with checks for markdownlint, broken links, spelling, workflow linting, and prose linting where feasible.
13. Add config files:
    - .markdownlint-cli2.jsonc
    - .lycheeignore
    - cspell.json
    - .vale.ini
    - styles/TempVoice/*.yml
14. Perform an accessibility pass on existing docs:
    - replace empty image alt text
    - ensure screenshots are supplementary, not the only source of meaning
    - add descriptive captions where needed
15. Update SUMMARY.md so all new docs are discoverable.

Acceptance criteria:
- GitHub detects repository health files.
- README links to all core governance files.
- CI fails on broken links or markdown errors.
- No newly added images have empty alt text.
- Section overview pages are no longer empty headings.
- New docs are linked from SUMMARY.md.
- The repository becomes understandable for users, contributors, and maintainers.
```

## حزمة التنفيذ المقترحة بقيمة 9000 دولار

هذه الحزمة ليست مجرد “كتابة صفحات”، بل **حزمة تأسيس وتشغيل Documentation Ops + Open Source Readiness**. الرقم **9000 دولار** منطقي إذا اعتُمدت كحزمة تنفيذية كاملة تُسلم مستودعًا قابلًا للصيانة والمراجعة الآلية، وليس فقط مجموعة ملفات Markdown منفصلة. يرتبط التسعير هنا بإجمالي **90 ساعة** على أساس **100 دولار/ساعة**.

| مسار التسليم            | المخرجات                                                          | الساعات | السعر/ساعة | القيمة |
| ----------------------- | ----------------------------------------------------------------- | ------: | ---------: | -----: |
| تأسيس المستودع          | README, LICENSE, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, SUPPORT |      18 |       100$ |  1800$ |
| الحوكمة وقوالب الفريق   | CODEOWNERS, MAINTAINERS, GOVERNANCE, ISSUE/PR templates           |      12 |       100$ |  1200$ |
| إعادة بناء بنية المحتوى | توسيع الصفحات الفارغة، architecture docs، glossary، tutorials     |      30 |       100$ |  3000$ |
| الترجمة والوصول         | localization docs، glossary، locale matrix، alt text pass         |      12 |       100$ |  1200$ |
| الأتمتة والجودة         | GitHub Actions، markdownlint، lychee، cspell، vale، actionlint    |      12 |       100$ |  1200$ |
| الإصدارات والتسليم      | CHANGELOG، versioning docs، release checklist، handoff notes      |       6 |       100$ |   600$ |

| المعلم                 | ما يُسلَّم                                                   | النسبة | الدفعة |
| ---------------------- | ------------------------------------------------------------ | -----: | -----: |
| بدء المشروع            | baseline audit، هيكل التنفيذ، README/repo files foundation   |    25% |  2250$ |
| اكتمال طبقة المستودع   | governance + community health + templates                    |    25% |  2250$ |
| اكتمال المحتوى الأساسي | expanded docs + architecture + localization base + CI        |    30% |  2700$ |
| QA والتسليم النهائي    | accessibility pass + changelog + release readiness + handoff |    20% |  1800$ |

إذا أردت تقديرًا أكثر محافظة، فيمكن اختزال الحزمة إلى **“Minimum Viable Docs Ops”** بنحو 45–55 ساعة، لكن ذلك سيؤدي غالبًا إلى حذف أجزاء عالية القيمة مثل Vale/أسلوب الكتابة، أو حوكمة أعمق، أو أمثلة ثنائية اللغة، أو تحسينات الوصول. أما الحزمة الحالية فتعطي نتيجة يمكن الدفاع عنها أمام مستخدمين ومساهمين ومراجعين.

## أصول التشغيل اليومية

### قائمة تدقيق جاهزة للـ Commit والـ PR

اعتماد **Conventional Commits** مفيد هنا لأنه يمنح سجلًا واضحًا ومقروءًا آليًا، ويتوافق جيدًا مع SemVer وسهولة توليد changelog.

#### قائمة تدقيق قبل الـ commit

- [ ] حدّثت الملف المقصود والروابط الداخلية المرتبطة به.
- [ ] أضفت الصفحة الجديدة إلى `SUMMARY.md` إذا كانت صفحة قابلة للتصفح.
- [ ] شغّلت `markdownlint`.
- [ ] شغّلت فحص الروابط `lychee`.
- [ ] شغّلت `cspell`.
- [ ] إذا أضفت صورًا، أضفت لها نصًا بديلًا وصفيًا.
- [ ] إذا غيّرت UI steps، حدّثت الصور أو أزلت الاعتماد الكامل عليها.
- [ ] إذا كان التغيير وظيفيًا/تحريريًا مهمًا، أضفت سطرًا مناسبًا إلى `CHANGELOG.md`.
- [ ] إذا أضفت مصطلحًا جديدًا، حدّثت `docs/reference/glossary.md` و/أو `docs/localization/glossary.md`.

#### قائمة تدقيق قبل فتح PR

- [ ] وصف PR يشرح **ما الذي تغير** و**لماذا**.
- [ ] جميع checks خضراء.
- [ ] لا توجد روابط مكسورة.
- [ ] لا توجد صفحات جديدة غير مربوطة من README أو SUMMARY.
- [ ] إذا كان التغيير يمس الترجمة، تم تحديث locale matrix أو تعليمات Crowdin.
- [ ] إذا كان التغيير يمس الصلاحيات/السلوك، تم تحديث architecture أو permissions model.
- [ ] إذا كان التغيير يمس الأمان أو الدعم، تم تحديث `SECURITY.md` أو `SUPPORT.md`.

### أمثلة رسائل Commit

```text
docs(readme): rewrite repository README with contributor and maintenance guidance
docs(contributing): add contribution workflow, review standards, and screenshot policy
docs(governance): add CODEOWNERS, MAINTAINERS, and lightweight governance docs
ci(docs): add markdownlint, lychee, cspell, and actionlint checks
docs(architecture): add channel lifecycle and permissions model documentation
docs(localization): add Crowdin process, glossary, and locale matrix
docs(accessibility): replace empty alt text and rewrite screenshot-only instructions
chore(release): add CHANGELOG and versioning policy
```

### قالب وصف PR

```markdown
## Summary

Describe the change in 2–5 sentences.

## Why

Explain the user, contributor, or maintainer problem this PR solves.

## Scope

- Files added:
- Files modified:
- Files removed:

## Validation

- [ ] markdownlint
- [ ] links checked
- [ ] spelling checked
- [ ] screenshots reviewed
- [ ] accessibility reviewed
- [ ] SUMMARY.md updated
- [ ] CHANGELOG.md updated if needed

## Screenshots

Add before/after screenshots only if they add value.

## Notes for reviewers

Call out any assumptions, follow-up tasks, or areas needing special review.
```

### فحوصات CI واللنترات الموصى بها

مستودع توثيق مثل هذا يستفيد أكثر شيء من **GitHub Actions** مع أربع فئات من الفحوصات:  
**سلامة Markdown** عبر `markdownlint-cli2`، **سلامة الروابط** عبر `lychee`, **سلامة الإملاء/المصطلحات** عبر `cspell`, و**سلامة Workflows** عبر `actionlint`. وإضافة **Vale** تمنح طبقة تحريرية/أسلوبية فوق ذلك، لأنه linter للنصوص لا للكود فقط.

| الفحص            | الأداة              | لماذا أوصي بها                                               | المرجع |
| ---------------- | ------------------- | ------------------------------------------------------------ | ------ |
| Markdown lint    | `markdownlint-cli2` | سريع ومرن ويعمل مباشرة مع Markdown/CommonMark/GFM            |        |
| رابط مكسور       | `lychee`            | فحص سريع للروابط في Markdown/HTML                            |        |
| تدقيق إملائي     | `cspell`            | مفيد للمصطلحات التقنية والأسماء الخاصة وقواميس متعددة اللغات |        |
| Workflow lint    | `actionlint`        | يفحص صحة ملفات GitHub Actions ويكشف أخطاء schema والتعبيرات  |        |
| Prose/style lint | `Vale`              | يطبق قواعد أسلوبية وجودة تحريرية على النصوص                  |        |

### مثال Workflow

```yaml
name: docs-quality

on:
  pull_request:
  push:
    branches: [main]

jobs:
  markdown:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: DavidAnson/markdownlint-cli2-action@v20
        with:
          globs: |
            **/*.md

  links:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Check links
        uses: lycheeverse/lychee-action@v2
        with:
          args: --no-progress --verbose --config .lychee.toml .

  spelling:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: streetsidesoftware/cspell-action@v8
        with:
          files: "**/*.{md,txt,yml,yaml}"
          config: cspell.json

  workflows:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: rhysd/actionlint@v1

  prose:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Vale
        run: |
          wget -O /tmp/vale.tar.gz https://github.com/errata-ai/vale/releases/latest/download/vale_Linux_64-bit.tar.gz
          tar -xzf /tmp/vale.tar.gz -C /tmp
          sudo mv /tmp/vale /usr/local/bin/vale
      - name: Run Vale
        run: vale .
```

### أمثلة إعدادات اللنترات

#### `.markdownlint-cli2.jsonc`

```json
{
  "config": {
    "MD013": false,
    "MD033": false,
    "MD041": false
  },
  "globs": ["**/*.md"],
  "ignores": [".gitbook/**"]
}
```

#### `.lychee.toml`

```toml
accept = [200, 206, 301, 302, 403, 429]
include_verbatim = true
max_concurrency = 8
timeout = 20
retry_wait_time = 2
user_agent = "TempVoice-Docs-LinkCheck"

exclude = [
  "^https://discord\\.gg/",
  "^https://discord\\.com/invite/",
  "^https://discordapp\\.com/channels/"
]
```

#### `cspell.json`

```json
{
  "version": "0.2",
  "language": "en",
  "useGitignore": true,
  "files": ["**/*.md", "**/*.yml", "**/*.yaml"],
  "ignorePaths": [".gitbook/**"],
  "words": ["TempVoice", "Crowdin", "Discord", "Topgg", "bitrate", "untrust", "unblock"],
  "dictionaryDefinitions": [],
  "dictionaries": []
}
```

#### `.vale.ini`

```ini
StylesPath = styles
MinAlertLevel = suggestion

[*.md]
BasedOnStyles = TempVoice
```

#### `styles/TempVoice/README.yml`

```yaml
extends: existence
message: "Avoid vague phrasing like '%s'. Prefer concrete, task-oriented wording."
level: warning
tokens:
  - very easy
  - simply
  - obviously
  - just
```

#### `styles/TempVoice/Voice.yml`

```yaml
extends: substitution
message: "Prefer '%s' instead of '%s'."
level: suggestion
swap:
  we: you
  our: your
  click here: select
```

### نماذج ملفات مولدة بالعربية والإنجليزية

القوالب التالية مقصودة كـ **starter files**، لا كنسخ نهائية مطولة. وهي مبنية على فكرة الكتابة الواضحة والمباشرة والاتساق التحريري الذي توصي به Google وMicrosoft، مع مراعاة القابلية للترجمة.

#### نموذج README بالعربية

```markdown
# توثيق TempVoice

مستودع التوثيق الرسمي لمنتج TempVoice.

## ما الذي ستجده هنا

- دليل البدء السريع للمستخدمين
- شرح إعدادات القنوات المؤقتة
- مرجع أوامر /voice
- الأسئلة الشائعة واستكشاف الأعطال
- وثائق الحوكمة والمساهمة وصيانة التوثيق

## لمن هذا المستودع

- مستخدمو TempVoice
- المساهمون في التوثيق
- المراجعون والمشرفون على المحتوى
- فرق الدعم الداخلي

## هيكل المستودع

- `getting-started/` البدء السريع
- `commands/` الأوامر
- `settings/` الإعدادات
- `faq/` الأسئلة الشائعة
- `troubleshooting/` استكشاف الأعطال
- `docs/` وثائق الصيانة والمعمارية والحوكمة

## كيف تساهم

اقرأ `CONTRIBUTING.md` قبل فتح أي Pull Request.

## الدعم

راجع `SUPPORT.md` لمعرفة متى تستخدم Discord ومتى تفتح Issue.

## الأمان

راجع `SECURITY.md` للإبلاغ عن الثغرات.

## الترخيص

هذا المستودع مرخّص بموجب `LICENSE`.

## فحوصات الجودة

يفحص CI الروابط، وMarkdown، والإملاء، وسير العمل تلقائيًا عند كل Pull Request.
```

#### نموذج README بالإنجليزية

```markdown
# TempVoice Documentation

Official documentation repository for TempVoice.

## What you will find here

- End-user getting started guides
- Temporary channel configuration docs
- `/voice` command reference
- FAQ and troubleshooting
- Repository governance, contribution, and maintenance docs

## Intended audience

- TempVoice users
- Documentation contributors
- Reviewers and maintainers
- Internal support teams

## Repository structure

- `getting-started/` quickstart
- `commands/` command reference
- `settings/` configuration reference
- `faq/` frequently asked questions
- `troubleshooting/` problem resolution
- `docs/` architecture, maintenance, governance

## Contributing

Please read `CONTRIBUTING.md` before opening a pull request.

## Support

See `SUPPORT.md` for support channels and issue-routing guidance.

## Security

See `SECURITY.md` for responsible disclosure.

## License

This repository is licensed under `LICENSE`.

## Quality checks

CI validates Markdown, links, spelling, and workflow files on every pull request.
```

#### نموذج CONTRIBUTING بالعربية

```markdown
# المساهمة في توثيق TempVoice

شكرًا لرغبتك في تحسين التوثيق.

## أنواع المساهمات

- تصحيح أخطاء لغوية أو روابط مكسورة
- تحسين الشرح أو إضافة أمثلة
- توسيع صفحات الأقسام الهيكلية
- تحسينات الوصول والترجمة
- إضافة قوالب أو فحوصات CI

## سير العمل

1. أنشئ فرعًا جديدًا.
2. عدّل الملفات المطلوبة.
3. حدّث `SUMMARY.md` إذا أضفت صفحة جديدة.
4. شغّل فحوصات الجودة محليًا.
5. افتح Pull Request باستخدام القالب المعتمد.

## معايير الكتابة

- اكتب بوضوح وبصوت فعّال.
- خاطب القارئ بصيغة مباشرة.
- استخدم المصطلحات المعتمدة من الـ glossary.
- لا تجعل الصور المصدر الوحيد للمعلومة.

## الصور والوصول

- أضف نصًا بديلًا وصفيًا لكل صورة.
- استخدم الصورة كدعم، لا كبديل للنص.

## الرسائل والالتزام

نستخدم Conventional Commits مثل:

- `docs(readme): ...`
- `ci(docs): ...`
- `chore(release): ...`
```

#### نموذج CONTRIBUTING بالإنجليزية

```markdown
# Contributing to TempVoice Documentation

Thank you for helping improve the documentation.

## Types of contributions

- Fix wording, typos, or broken links
- Improve task clarity and examples
- Expand skeletal section landing pages
- Improve accessibility and localization
- Add templates, governance, or CI quality checks

## Workflow

1. Create a new branch.
2. Make the required changes.
3. Update `SUMMARY.md` if you add a new page.
4. Run local quality checks.
5. Open a pull request using the repository template.

## Writing standards

- Prefer clear, active voice.
- Address the reader directly.
- Use approved terminology from the glossary.
- Do not make screenshots the only source of meaning.

## Images and accessibility

- Add descriptive alt text to every image.
- Use screenshots as support, not replacement.

## Commit format

We use Conventional Commits, for example:

- `docs(readme): ...`
- `ci(docs): ...`
- `chore(release): ...`
```

#### نموذج API docs بالعربية

```markdown
# مرجع API

> الحالة الحالية: لا يوفّر TempVoice حاليًا API عامة موثقة للاستعمال الخارجي.

## لماذا توجد هذه الصفحة؟

توجد هذه الصفحة لإزالة أي غموض حول وجود API عامة.

## النطاق الحالي

- لا توجد واجهة REST عامة للمطورين
- لا توجد Webhooks عامة موثقة
- لا توجد مفاتيح API عامة للمستهلكين الخارجيين

## إذا تغيّر ذلك مستقبلًا

يجب أن يتضمن هذا الملف:

- عنوان الأساس Base URL
- المصادقة Authentication
- حدود المعدل Rate Limits
- الأخطاء Error Model
- أمثلة الطلب/الاستجابة
- سجل التغييرات الخاص بالـ API

## قالب OpenAPI مستقبلي

- openapi: 3.1.0
- info.title: TempVoice API
- info.version: 0.1.0
- servers:
  - url: https://api.example.com
```

#### نموذج API docs بالإنجليزية

```markdown
# API Reference

> Current status: TempVoice does not currently expose a documented public API for third-party developers.

## Why this page exists

This page exists to remove ambiguity about public API availability.

## Current scope

- No documented public REST API
- No documented public webhooks
- No public API keys for third-party consumers

## If this changes later

This file should document:

- Base URL
- Authentication
- Rate limits
- Error model
- Request/response examples
- API-specific changelog

## Future OpenAPI starter

- openapi: 3.1.0
- info.title: TempVoice API
- info.version: 0.1.0
- servers:
  - url: https://api.example.com
```

## الجدول الزمني والمخاطر

الجدول التالي يفترض تنفيذ الحزمة كاملة خلال أربعة أسابيع عمل، مع إمكانية ضغط بعض المهام إذا أراد الفريق بدء التنفيذ مباشرة دون انتظار مراجعات طويلة. ترتيب التنفيذ هنا يقصد تقليل إعادة العمل: أولًا ملفات صحة المستودع، ثم البنية التحريرية، ثم الأتمتة، ثم التحسينات النهائية. وهو ترتيب يتوافق مع اعتماد GitHub على health files وTemplates وActions وbranch governance.

```mermaid
gantt
    title TempVoice Documentation remediation timeline
    dateFormat  YYYY-MM-DD
    axisFormat  %d %b

    section Foundation
    Audit freeze and IA map              :a1, 2026-06-27, 2d
    README + LICENSE + CONTRIBUTING      :a2, after a1, 3d
    CODE_OF_CONDUCT + SECURITY + SUPPORT :a3, after a1, 2d
    Templates + CODEOWNERS               :a4, after a2, 2d

    section Content
    Expand skeletal section pages        :b1, 2026-07-03, 5d
    Architecture + glossary docs         :b2, after b1, 4d
    Tutorials + versioning + changelog   :b3, after b1, 4d

    section Quality
    CI workflows and linter configs      :c1, 2026-07-10, 4d
    Accessibility pass                   :c2, after c1, 3d
    Localization process docs            :c3, after c1, 3d

    section Finalization
    API reference or explicit no-API doc :d1, 2026-07-17, 2d
    Final QA and release handoff         :d2, after d1, 3d
```

### سجل المخاطر والتخفيف

| الخطر                                                                   | الاحتمال | الأثر           | التخفيف                                                                                           |
| ----------------------------------------------------------------------- | -------- | --------------- | ------------------------------------------------------------------------------------------------- |
| وجود ملفات صحة مجتمع افتراضية على مستوى المنظمة تختلف عن النسخ المقترحة | متوسط    | متوسط           | افحص أولًا ما إذا كانت المنظمة تستخدم `.github` افتراضية؛ إن وُجدت، قرر ما يجب تخصيصه محليًا فقط. |
| عدم وضوح ما إذا كانت للمنتج API عامة فعلًا                              | مرتفع    | متوسط           | أضف وثيقة “No public API currently” مبدئيًا، ثم استبدلها لاحقًا مرجعيًا إذا تقرر نشر API.         |
| تغيّر واجهات TempVoice بسرعة فيصبح المحتوى القديم مضللًا                | متوسط    | عالٍ            | اربط التوثيق بسياسة إصدار وCHANGELOG، وأضف “Last reviewed” داخل الصفحات المهمة.                   |
| الروابط الخارجية إلى Discord أو صفحات الدعم قد تُحدِث ضوضاء في CI       | عالٍ     | منخفض إلى متوسط | اضبط `.lycheeignore` وaccept codes بشكل حذر، ووثّق الاستثناءات بدل تعطيل الفحص كليًا.             |
| فحوصات الأسلوب قد تنتج false positives عالية في البداية                 | متوسط    | متوسط           | ابدأ بقواعد Vale/CSpell محافظة، ثم شددها تدريجيًا بعد أول جولة تنظيف.                             |
| الاعتماد الزائد على الصور الحالية يعيق تحسين الوصول                     | عالٍ     | عالٍ            | اجعل كل صورة تابعة للنص، لا أصلًا له؛ أضف alt text وتعليمات نصية كاملة.                           |
| عدم وجود مالكين واضحين للمسارات الجديدة                                 | متوسط    | عالٍ            | أضف `CODEOWNERS` وفعّل “Require review from Code Owners” ضمن branch protection.                   |

### الحكم النهائي

من منظور **التوثيق المنتجّي**، المستودع الحالي مفيد وقابل للتصفح ويغطي مساحة وظيفية واسعة من TempVoice.  
من منظور **الجاهزية المفتوحة المصدر**، فهو **ناقص بشكل جوهري**.  
ومن منظور **قابلية الصيانة والاتساق التحريري**، فهو **متفاوت العمق ويحتاج إلى طبقة تشغيل Docs Ops كاملة**.

إذا نُفِّذت الخطة أعلاه، فستنتقل الحالة من:

**“مستودع docs لمستخدم نهائي”**  
إلى  
**“مستودع توثيق احترافي، قابل للمساهمة، محكوم، ومؤتمت الجودة”**.
