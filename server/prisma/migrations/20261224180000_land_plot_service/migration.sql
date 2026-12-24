-- A new service, "Plot of land", after the ones the website has. The admin can change, move, hide or
-- delete it like any other (Admin › Services). A database that already has a service at this address
-- is left as it is. Its Hebrew is in src/modules/languages/bundled/he.ts.
INSERT INTO "services" ("id", "slug", "title_ka", "title_en", "title_ru", "summary_ka", "summary_en", "summary_ru", "description_ka", "description_en", "description_ru", "features_ka", "features_en", "features_ru", "image_id", "visible", "position", "updated_at")
SELECT gen_random_uuid(), 'land-plot',
  'მიწის ნაკვეთი', 'Plot of land', 'Земельный участок',
  'მშენებლობისთვის შესაფერისი მიწის ნაკვეთის შერჩევა და შეფასება', 'Choosing and assessing the right plot of land to build on', 'Подбор и оценка земельного участка под строительство',
  'მშენებლობისთვის შესაფერისი მიწის ნაკვეთის შერჩევა და შეფასება', 'Choosing and assessing the right plot of land to build on', 'Подбор и оценка земельного участка под строительство',
  ARRAY['ნაკვეთის შერჩევა თქვენი პროექტისთვის', 'მდებარეობის, რელიეფისა და მისასვლელის შეფასება', 'საკადასტრო და საკუთრების დოკუმენტების შემოწმება', 'კომუნიკაციებისა და სამშენებლო პირობების შემოწმება']::text[],
  ARRAY['Finding a plot for your project', 'Location, terrain and access assessment', 'Cadastral and ownership document check', 'Utilities and building conditions check']::text[],
  ARRAY['Подбор участка под ваш проект', 'Оценка расположения, рельефа и подъезда', 'Проверка кадастровых документов и права собственности', 'Проверка коммуникаций и условий застройки']::text[],
  NULL, true, (SELECT COALESCE(MAX("position"), -1) + 1 FROM "services"), now()
WHERE NOT EXISTS (SELECT 1 FROM "services" WHERE "slug" = 'land-plot');
