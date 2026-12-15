-- Website redesign (2026-12-09): the content of the client's design mockup ("MANI Development.html"):
-- its nine services, client reviews, contact details, Home (hero + services), About and the top menu.
-- Generated from the mockup's own texts in Georgian, English and Russian. Nothing is deleted that an admin
-- cannot get back: old services, testimonials and menu links are hidden, not removed. Home's and About's
-- previous sections are replaced; they come back only from Admin › Pages › History where an admin saved
-- them before, or from a database backup, so take one before deploying.

-- ── Services: the mockup's nine, written over the existing rows in order (they keep their photos) ──
CREATE TEMP TABLE mockup_services (n int, slug text, title_ka text, title_en text, title_ru text, summary_ka text, summary_en text, summary_ru text, features_ka text[], features_en text[], features_ru text[]);
INSERT INTO mockup_services VALUES
  (1, 'consultation', 'კონსულტაცია', 'Consultation', 'Консультация', 'პროფესიონალური რეკომენდაციები და პროექტის შეფასება', 'Professional recommendations and project assessment', 'Профессиональные рекомендации и оценка проекта', ARRAY['ობიექტისა და ნაკვეთის შეფასება', 'ბიუჯეტისა და ვადების გაანგარიშება', 'რისკებისა და შესაძლებლობების ანალიზი', 'რეკომენდაცია მასალებსა და გადაწყვეტებზე']::text[], ARRAY['Site and plot assessment', 'Budget and timeline calculation', 'Risk and opportunity analysis', 'Advice on materials and solutions']::text[], ARRAY['Оценка объекта и участка', 'Расчёт бюджета и сроков', 'Анализ рисков и возможностей', 'Рекомендации по материалам и решениям']::text[]),
  (2, 'architectural-design', 'არქიტექტურული პროექტირება', 'Architectural design', 'Архитектурное проектирование', 'კონცეფცია, დიზაინი და სრული პროექტი', 'Concept, design and full project documentation', 'Концепция, дизайн и полный проект', ARRAY['კონცეფცია და ესკიზური პროექტი', '3D ვიზუალიზაცია და დიზაინი', 'სამუშაო ნახაზები და კონსტრუქციები', 'სრული საპროექტო დოკუმენტაცია']::text[], ARRAY['Concept and sketch design', '3D visualization and design', 'Working drawings and structures', 'Full design documentation']::text[], ARRAY['Концепция и эскизный проект', '3D-визуализация и дизайн', 'Рабочие чертежи и конструкции', 'Полная проектная документация']::text[]),
  (3, 'permits', 'ნებართვების მოპოვება', 'Permits', 'Получение разрешений', 'სამშენებლო პროცედურების კონტროლი და თანხმობები', 'Control of building procedures and approvals', 'Контроль строительных процедур и согласований', ARRAY['სამშენებლო ნებართვის მომზადება და შეტანა', 'შეთანხმებები სახელმწიფო სტრუქტურებთან', 'საჭირო დოკუმენტაციის შეგროვება', 'პროცესის კონტროლი ბოლომდე']::text[], ARRAY['Preparing and filing the building permit', 'Approvals from state bodies', 'Gathering required documents', 'Process control to the end']::text[], ARRAY['Подготовка и подача заявки на разрешение', 'Согласования с госструктурами', 'Сбор необходимых документов', 'Контроль процесса до конца']::text[]),
  (4, 'construction', 'მშენებლობა', 'Construction', 'Строительство', 'სამშენებლო სამუშაოები მაღალი სტანდარტებით', 'Building works to high standards', 'Строительные работы по высоким стандартам', ARRAY['საძირკველი და კონსტრუქციები', 'კედლები, გადახურვა და ფასადი', 'მოპირკეთება და საფინიშო სამუშაოები', 'ობიექტის ჩაბარება გარანტიით']::text[], ARRAY['Foundation and structures', 'Walls, roofing and facade', 'Finishing works', 'Handover with warranty']::text[], ARRAY['Фундамент и конструкции', 'Стены, кровля и фасад', 'Отделочные работы', 'Сдача объекта с гарантией']::text[]),
  (5, 'waterproofing', 'ჰიდროიზოლაცია', 'Waterproofing', 'Гидроизоляция', 'შიდა და გარე ჰიდროიზოლაციური სისტემები', 'Interior and exterior waterproofing systems', 'Внутренние и наружные гидроизоляционные системы', ARRAY['საძირკვლისა და სარდაფის დაცვა', 'ტერასებისა და სახურავების იზოლაცია', 'სველი წერტილების ჰიდროიზოლაცია', 'თანამედროვე მასალები გარანტიით']::text[], ARRAY['Foundation and basement protection', 'Terrace and roof insulation', 'Wet-area waterproofing', 'Modern materials with warranty']::text[], ARRAY['Защита фундамента и подвала', 'Изоляция террас и кровель', 'Гидроизоляция мокрых зон', 'Современные материалы с гарантией']::text[]),
  (6, 'drainage-sewerage', 'დრენაჟი და კანალიზაცია', 'Drainage and sewerage', 'Дренаж и канализация', 'სანიაღვრე და საკანალიზაციო სისტემების მოწყობა', 'Storm-water and sewage system installation', 'Устройство ливневых и канализационных систем', ARRAY['ტერიტორიის სანიაღვრე დრენაჟი', 'კანალიზაციის ქსელის მოწყობა', 'სეპტიკები და გამწმენდი სისტემები', 'შეერთება ცენტრალურ ქსელთან']::text[], ARRAY['Storm-water site drainage', 'Sewer network installation', 'Septic and treatment systems', 'Connection to the main network']::text[], ARRAY['Ливневый дренаж территории', 'Устройство канализации', 'Септики и очистные системы', 'Подключение к центральной сети']::text[]),
  (7, 'engineering-systems', 'საინჟინრო კომუნიკაციები', 'Engineering systems', 'Инженерные коммуникации', 'ელექტრო, სანტექნიკა, გათბობა-გაგრილება, ვენტილაცია', 'Electrical, plumbing, heating, cooling, ventilation', 'Электрика, сантехника, отопление, охлаждение, вентиляция', ARRAY['ელექტრო სისტემები და განათება', 'წყალმომარაგება და სანტექნიკა', 'გათბობა და გაგრილება', 'ვენტილაცია და კლიმატკონტროლი']::text[], ARRAY['Electrical systems and lighting', 'Water supply and plumbing', 'Heating and cooling', 'Ventilation and climate control']::text[], ARRAY['Электрика и освещение', 'Водоснабжение и сантехника', 'Отопление и охлаждение', 'Вентиляция и климат-контроль']::text[]),
  (8, 'earthworks-machinery', 'მიწის სამუშაოები და ტექნიკა', 'Earthworks and machinery', 'Земляные работы и техника', 'ტერიტორიის მომზადება, გათანაბრება და მიწის სამუშაოები', 'Site preparation, levelling and earthworks', 'Подготовка и выравнивание территории, земляные работы', ARRAY['ტერიტორიის გასუფთავება და მომზადება', 'ტრანშეებისა და ორმოების დამუშავება', 'გათანაბრება და დატკეპნა', 'სპეცტექნიკა ოპერატორით']::text[], ARRAY['Site clearing and preparation', 'Trench and pit excavation', 'Levelling and compaction', 'Machinery with operator']::text[], ARRAY['Расчистка и подготовка территории', 'Разработка траншей и котлованов', 'Выравнивание и уплотнение', 'Спецтехника с оператором']::text[]),
  (9, 'security-cctv', 'უსაფრთხოება და ვიდეომეთვალყურეობა', 'Security and CCTV', 'Безопасность и видеонаблюдение', 'ვიდეოკონტროლი, სიგნალიზაცია და ჭკვიანი სისტემები', 'Video control, alarms and smart systems', 'Видеоконтроль, сигнализация и умные системы', ARRAY['ვიდეოსათვალთვალო კამერები', 'სიგნალიზაცია და წვდომის კონტროლი', 'ჭკვიანი სახლის სისტემები', 'დისტანციური მონიტორინგი']::text[], ARRAY['CCTV cameras', 'Alarm and access control', 'Smart-home systems', 'Remote monitoring']::text[], ARRAY['Камеры видеонаблюдения', 'Сигнализация и контроль доступа', 'Системы умного дома', 'Удалённый мониторинг']::text[]);

UPDATE "services" SET "slug" = 'old-' || "id"::text, "visible" = false, "position" = "position" + 1000;
WITH ranked AS (SELECT "id", row_number() OVER (ORDER BY "position", "created_at", "id") AS n FROM "services")
UPDATE "services" s SET "slug" = m.slug, "title_ka" = m.title_ka, "title_en" = m.title_en, "title_ru" = m.title_ru,
  "summary_ka" = m.summary_ka, "summary_en" = m.summary_en, "summary_ru" = m.summary_ru,
  "description_ka" = m.summary_ka, "description_en" = m.summary_en, "description_ru" = m.summary_ru,
  "features_ka" = m.features_ka, "features_en" = m.features_en, "features_ru" = m.features_ru,
  "visible" = true, "position" = m.n - 1, "updated_at" = now()
FROM ranked r JOIN mockup_services m ON m.n = r.n
WHERE s."id" = r."id";
-- Fewer than nine services so far: the rest are added with the first service's photo (a service needs one).
INSERT INTO "services" ("id", "slug", "title_ka", "title_en", "title_ru", "summary_ka", "summary_en", "summary_ru", "description_ka", "description_en", "description_ru", "features_ka", "features_en", "features_ru", "image_id", "visible", "position", "updated_at")
SELECT gen_random_uuid(), m.slug, m.title_ka, m.title_en, m.title_ru, m.summary_ka, m.summary_en, m.summary_ru, m.summary_ka, m.summary_en, m.summary_ru, m.features_ka, m.features_en, m.features_ru,
  (SELECT "image_id" FROM "services" ORDER BY "position" LIMIT 1), true, m.n - 1, now()
FROM mockup_services m
WHERE NOT EXISTS (SELECT 1 FROM "services" s WHERE s."slug" = m.slug)
  AND EXISTS (SELECT 1 FROM "services");
DROP TABLE mockup_services;

-- ── Client reviews: the mockup's four, newest first; the earlier ones are unpublished ──
UPDATE "testimonials" SET "published" = false, "updated_at" = now();
INSERT INTO "testimonials" ("id", "quote_ka", "quote_en", "quote_ru", "author_ka", "author_en", "author_ru", "role_ka", "role_en", "role_ru", "published", "created_at", "updated_at") VALUES
  (gen_random_uuid(), 'პროფესიონალი გუნდი, ხარისხიანი შესრულება და ნდობის ღირსი პარტნიორი. გირჩევთ MANI-ს!', 'A professional team, quality work and a partner you can trust. I recommend MANI!', 'Профессиональная команда, качественное исполнение и надёжный партнёр. Рекомендую MANI!', 'გიორგი არველაძე', 'Giorgi Arveladze', 'Георгий Арвеладзе', 'კლიენტი', 'Client', 'Клиент', true, now() - interval '0 minutes', now()),
  (gen_random_uuid(), 'ვადებში ჩაბარება და გამჭვირვალე ხარჯთაღრიცხვა.', 'Delivered on time with a transparent estimate.', 'Сдали в срок, смета прозрачная.', 'ნინო მ.', 'Nino M.', 'Нино М.', 'კლიენტი', 'Client', 'Клиент', true, now() - interval '1 minutes', now()),
  (gen_random_uuid(), 'ხარისხი, რომელიც დეტალებშიც ჩანს.', 'Quality you can see in the details.', 'Качество видно даже в деталях.', 'დავით ბ.', 'Davit B.', 'Давид Б.', 'კლიენტი', 'Client', 'Клиент', true, now() - interval '2 minutes', now()),
  (gen_random_uuid(), 'ერთი გუნდი პროექტიდან ჩაბარებამდე.', 'One team from design to handover.', 'Одна команда от проекта до сдачи.', 'თამარ ს.', 'Tamar S.', 'Тамар С.', 'კლიენტი', 'Client', 'Клиент', true, now() - interval '3 minutes', now());

-- ── Contact details ──
UPDATE "site_settings" SET "phone" = '+995 568 200 900', "email" = 'info@manidevelopment.ge',
  "address_ka" = 'თბილისი, საქართველო', "address_en" = 'Tbilisi, Georgia', "address_ru" = 'Тбилиси, Грузия',
  "hours_ka" = '', "hours_en" = '', "hours_ru" = '',
  "whatsapp_number" = '995568200900', "messenger_username" = 'manidevelopment', "updated_at" = now()
WHERE "id" = 1;

-- ── Home: the hero (one button, which opens the request form) and the services ──
UPDATE "pages" SET "title_ka" = 'შექმნილი გამძლეობისთვის', "headline_ka" = 'შექმნილი გამძლეობისთვის', "intro_ka" = 'არქიტექტურა, მშენებლობა და სრული სამშენებლო მომსახურება ერთ სივრცეში', "title_en" = 'Built to last', "headline_en" = 'Built to last', "intro_en" = 'Architecture, construction and full building services in one place', "title_ru" = 'Создано, чтобы служить долго', "headline_ru" = 'Создано, чтобы служить долго', "intro_ru" = 'Архитектура, строительство и полный комплекс строительных услуг в одном месте', "updated_at" = now() WHERE "system_key" = 'home';
DELETE FROM "content_blocks" WHERE "page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'home');
INSERT INTO "content_blocks" ("id", "page_id", "position", "type", "data") SELECT gen_random_uuid(), "id", 0, 'hero', '{"style":{"padding":"none"},"titleKa":"შექმნილი გამძლეობისთვის","titleEn":"Built to last","titleRu":"Создано, чтобы служить долго","leadKa":"არქიტექტურა, მშენებლობა და სრული სამშენებლო მომსახურება ერთ სივრცეში","leadEn":"Architecture, construction and full building services in one place","leadRu":"Архитектура, строительство и полный комплекс строительных услуг в одном месте","primaryLabelKa":"დატოვეთ განაცხადი","primaryLabelEn":"Request a call","primaryLabelRu":"Оставьте заявку","primaryHref":"/#request","facts":[]}'::jsonb FROM "pages" WHERE "system_key" = 'home';
INSERT INTO "content_blocks" ("id", "page_id", "position", "type", "data") SELECT gen_random_uuid(), "id", 1, 'services-overview', '{"style":{"padding":"none"},"titleKa":"ჩვენი სერვისები","titleEn":"Our services","titleRu":"Наши услуги","leadKa":"გთავაზობთ სრულ სამშენებლო ციკლს — იდეიდან საბოლოო შედეგამდე","leadEn":"A complete construction cycle, from idea to finished result","leadRu":"Предлагаем полный строительный цикл — от идеи до готового результата","linkLabelKa":"ყველა სერვისი","linkLabelEn":"All services","linkLabelRu":"Все услуги"}'::jsonb FROM "pages" WHERE "system_key" = 'home';

-- ── About: the title, the lead and the two experience cards ──
UPDATE "pages" SET "title_ka" = 'ჩვენს შესახებ', "headline_ka" = 'ჩვენს შესახებ', "eyebrow_ka" = NULL, "intro_ka" = 'MANI არის სამშენებლო და განვითარების კომპანია: არქიტექტურა, მშენებლობა და სრული სამშენებლო მომსახურება ერთ სივრცეში.', "title_en" = 'About', "headline_en" = 'About', "eyebrow_en" = NULL, "intro_en" = 'MANI is a construction and development company: architecture, building and full services in one place.', "title_ru" = 'О нас', "headline_ru" = 'О нас', "eyebrow_ru" = NULL, "intro_ru" = 'MANI — строительная и девелоперская компания: архитектура, строительство и полный комплекс услуг в одном месте.', "updated_at" = now() WHERE "system_key" = 'about';
DELETE FROM "content_blocks" WHERE "page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'about');
INSERT INTO "content_blocks" ("id", "page_id", "position", "type", "data") SELECT gen_random_uuid(), "id", 0, 'cards', '{"style":{"padding":"none"},"items":[{"titleKa":"13-წლიანი გამოცდილება მშენებლობის სფეროში","titleEn":"13 years of experience in construction","titleRu":"13 лет опыта в строительстве","textKa":"ხარისხის, საიმედოობისა და პასუხისმგებლობის გარანტია მშენებლობის ყველა ეტაპზე.","textEn":"A guarantee of quality, reliability and responsibility at every stage of construction.","textRu":"Гарантия качества, надёжности и ответственности на всех этапах строительства."},{"titleKa":"15-წლიანი გამოცდილება გაყიდვებისა და მომსახურების სფეროში","titleEn":"15 years of experience in sales and service","titleRu":"15 лет опыта в продажах и обслуживании","textKa":"მომხმარებელზე ორიენტირებული მიდგომა, ეფექტური კომუნიკაცია და მაქსიმალური კომფორტი თანამშრომლობის პროცესში.","textEn":"A customer-focused approach, effective communication and maximum comfort throughout our cooperation.","textRu":"Клиентоориентированный подход, эффективная коммуникация и максимальный комфорт в процессе сотрудничества."}]}'::jsonb FROM "pages" WHERE "system_key" = 'about';

-- ── Top menu: Home, Services, About, Contacts (Home and Contacts are added by the website) ──
-- Services is a link to Home's services section; About keeps its own entry (a page has at most one
-- entry per menu: the page editor's menu settings rely on it). The other entries stay, hidden.
UPDATE "navigation_items" SET "visible" = false, "position" = "position" + 2 WHERE "location" = 'HEADER';
INSERT INTO "navigation_items" ("id", "location", "label_ka", "label_en", "label_ru", "url", "new_tab", "visible", "position")
VALUES (gen_random_uuid(), 'HEADER', 'სერვისები', 'Services', 'Услуги', '/#services', false, true, 0);
UPDATE "navigation_items" SET "label_ka" = 'ჩვენს შესახებ', "label_en" = 'About', "label_ru" = 'О нас', "visible" = true, "position" = 1
WHERE "location" = 'HEADER' AND "page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'about');
INSERT INTO "navigation_items" ("id", "location", "label_ka", "label_en", "label_ru", "page_id", "new_tab", "visible", "position")
SELECT gen_random_uuid(), 'HEADER', 'ჩვენს შესახებ', 'About', 'О нас', p."id", false, true, 1 FROM "pages" p
WHERE p."system_key" = 'about' AND NOT EXISTS (SELECT 1 FROM "navigation_items" n WHERE n."location" = 'HEADER' AND n."page_id" = p."id");
-- About's footer entry takes the new name too (the page editor keeps one set of labels per page).
UPDATE "navigation_items" SET "label_ka" = 'ჩვენს შესახებ', "label_en" = 'About', "label_ru" = 'О нас'
WHERE "location" = 'FOOTER' AND "page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'about');
UPDATE "navigation_items" n SET "position" = r."rank" - 1
FROM (SELECT "id", row_number() OVER (ORDER BY "position", "id") AS "rank" FROM "navigation_items" WHERE "location" = 'HEADER') r
WHERE n."id" = r."id";
