/* Rus tili lug'ati: brauzerda ham, serverda (bot xabarlari) ham ishlatiladi. */
var RU = (function () {
  // To'liq mos kelganda ishlaydigan qisqa so'zlar
  var X = {
    'Du': 'Пн', 'Se': 'Вт', 'Chor': 'Ср', 'Pay': 'Чт', 'Ju': 'Пт', 'Sha': 'Сб', 'Yak': 'Вс',
    'Yan': 'Янв', 'Fev': 'Фев', 'Mar': 'Мар', 'Apr': 'Апр', 'May': 'Май', 'Iyn': 'Июн', 'Iyl': 'Июл', 'Avg': 'Авг', 'Sen': 'Сен', 'Okt': 'Окт', 'Noy': 'Ноя', 'Dek': 'Дек',
    'Bron': 'Запись', 'Bekor': 'Отмена', 'Dam': 'Вых.', 'Faol': 'Активен', 'Yangi': 'Новый', 'Yopiq': 'Закрыто', 'Usta': 'Мастер', 'Sana': 'Дата', 'Narxi': 'Цена', 'Ism': 'Имя',
    'Asosiy': 'Главная', 'Profil': 'Профиль', 'Bronlar': 'Записи', 'Sevimli': 'Избранное', 'Tarix': 'История', 'Shahar': 'Город', 'Nomi': 'Название', 'Tavsif': 'Описание',
    'Manzil': 'Адрес', 'Telefon': 'Телефон', 'Tanaffus': 'Перерыв', 'Ochilish': 'Открытие', 'Yopilish': 'Закрытие', 'Saqlash': 'Сохранить', 'Yuborish': 'Отправить',
    'Bugun': 'Сегодня', 'Ertaga': 'Завтра', 'Rad etish': 'Отклонить', 'Yopish': 'Закрыть', 'Orqaga': 'Назад', 'Reklama': 'Реклама', 'Xarita': 'Карта', 'Aksiya': 'Акция',
    'Ulashish': 'Поделиться', 'Muqova': 'Обложка', 'Tasdiqlangan': 'Подтверждён', 'Kutilmoqda': 'Ожидает', 'Kelmadi': 'Не пришёл', 'Yakunlandi': 'Завершено',
    'Bloklash': 'Заблокировать', 'Ishlatish': 'Использовать', 'Kategoriya': 'Категория', 'Lavozim': 'Должность', 'Xizmatlar': 'Услуги', 'Ma\'lumot': 'Информация',
    'PRO': 'PRO', 'Statistika': 'Статистика', 'Biznesim': 'Мой бизнес', 'Bronlarim': 'Мои записи', 'Sevimlilar': 'Избранное', 'Bizneslar': 'Бизнесы',
    'Barchasi': 'Все', 'Ochiq': 'Открыто', 'Reyting': 'Рейтинг', 'Toshkent': 'Ташкент', 'Admin': 'Админ', 'Boshqa': 'Другое', 'Xatolik': 'Ошибка', 'Topilmadi': 'Не найдено', 'Faol:': 'Активен:', 'Har': 'Каждое',
    'Dushanba': 'Понедельник', 'Seshanba': 'Вторник', 'Chorshanba': 'Среда', 'Payshanba': 'Четверг', 'Juma': 'Пятница', 'Shanba': 'Суббота', 'Yakshanba': 'Воскресенье'
  };
  // Iboralar (uzunlari birinchi almashtiriladi)
  var P = [
    // --- Umumiy
    ['Xayrli tong', 'Доброе утро'], ['Xayrli kun', 'Добрый день'], ['Xayrli kech', 'Добрый вечер'], ['Xayrli tun', 'Доброй ночи'],
    ['Qaysi xizmat kerak? Bir necha soniyada bron qiling.', 'Какая услуга нужна? Запишитесь за пару секунд.'],
    ['Xizmat yoki biznes qidirish', 'Поиск услуги или бизнеса'], ['Kategoriyalar', 'Категории'],
    ['Tavsiya etiladi', 'Рекомендуем'], ['Reytingda yetakchilar', 'Лидеры рейтинга'],
    ['Hozircha bizneslar yo\'q.', 'Пока нет бизнесов.'], ['Birinchi bo\'lib o\'z biznesingizni qo\'shing:', 'Добавьте свой бизнес первым:'], ['Profil → Biznes rejimi', 'Профиль → Режим бизнеса'],
    ['Hozir ochiq', 'Сейчас открыто'], ['Yaqin', 'Рядом'], ['Reyting', 'Рейтинг'], ['Sharhlar', 'Отзывы'], ['Arzon', 'Дешевле'], ['Yangi', 'Новые'],
    ['Hech narsa topilmadi', 'Ничего не найдено'], ['Sevimli bizneslar yo\'q', 'Нет избранных бизнесов'], ['Yana ko\'rsatish', 'Показать ещё'],
    ['dan', 'от'],
    // --- Biznes sahifasi
    ['Tasdiqlangan', 'Подтверждён'], ['Qo\'ng\'iroq', 'Позвонить'], ['Ustalar', 'Мастера'], ['Xizmatlar hali qo\'shilmagan', 'Услуги пока не добавлены'],
    ['Bron uchun', 'Для записи берётся депозит'], ['% depozit olinadi', '%'],
    ['Biznes javobi', 'Ответ бизнеса'], ['Hali sharhlar yo\'q. Birinchi bo\'ling!', 'Отзывов пока нет. Будьте первым!'], ['ta baho', 'оценок'], ['baho', 'оценок'],
    ['Ish vaqti', 'Часы работы'], ['Dam olish', 'Выходной'], ['· tanaffus', '· перерыв'],
    ['Bron darhol tasdiqlanadi', 'Запись подтверждается сразу'], ['Bron biznes tasdiqlagandan keyin kuchga kiradi', 'Запись вступит в силу после подтверждения бизнесом'],
    ['Boshlanishiga', 'За'], ['daqiqa qolguncha bekor qilish yoki ko\'chirish mumkin', 'мин до начала можно отменить или перенести'],
    ['Shikoyat qilish', 'Пожаловаться'], ['Shikoyat yuborildi. Rahmat!', 'Жалоба отправлена. Спасибо!'], ['Shikoyat', 'Жалоба'],
    ['Nima bo\'ldi? Qisqacha yozing', 'Что случилось? Напишите кратко'],
    ['Birinchi tashrif uchun', 'Для первого визита'], ['Barcha xizmatlarga', 'На все услуги'], ['gacha', 'до'],
    ['Sodiqlik dasturi', 'Программа лояльности'],
    ['Bepul', 'Бесплатно'], ['daqiqa', 'мин'], ['daq', 'мин'], ['so\'m', 'сум'],
    // --- Bron oynasi
    ['Vaqtni o\'zgartirish', 'Изменить время'], ['Istalgan usta', 'Любой мастер'], ['Bo\'sh vaqtlar', 'Свободное время'], ['Yuklanmoqda…', 'Загрузка…'],
    ['Izoh (ixtiyoriy)', 'Комментарий (необязательно)'], ['Masalan: 2 kishi bo\'lamiz', 'Например: нас будет двое'],
    ['Tasdiqlash uchun', 'Для подтверждения'], ['depozit', 'депозит'], ['to\'lanadi', 'будет оплачен'],
    ['Vaqtni tanlang', 'Выберите время'], ['ga bron qilish', ' — записаться'],
    ['Bu kunga bo\'sh vaqt yo\'q 😔', 'На этот день нет свободного времени 😔'], ['Boshqa kunni tanlang', 'Выберите другой день'],
    ['Bo\'sh joy chiqsa xabar bering', 'Сообщите, если освободится место'], ['Rahmat! Bo\'sh joy chiqsa xabar beramiz 🔔', 'Спасибо! Сообщим, если освободится место 🔔'],
    ['Depozitni to\'lang', 'Оплатите депозит'], ['Joy 10 daqiqa ushlab turiladi. Depozit:', 'Место держится 10 минут. Депозит:'], ['To\'lash', 'Оплатить'],
    ['Bron tasdiqlandi!', 'Запись подтверждена!'], ['Vaqt o\'zgartirildi!', 'Время изменено!'], ['So\'rov yuborildi', 'Заявка отправлена'],
    ['1 soat oldin eslatma yuboramiz ⏰', 'Напомним за 1 час ⏰'], ['Biznes tasdiqlagach xabar beramiz', 'Сообщим, когда бизнес подтвердит'],
    ['To\'lov qabul qilindi', 'Оплата принята'], ['To\'lov bekor qilindi', 'Оплата отменена'], ['To\'lov kutilmoqda', 'Ожидает оплаты'],
    // --- Bronlarim
    ['Kelgusi', 'Предстоящие'], ['Tarix bo\'sh', 'История пуста'], ['Faol bronlar yo\'q.', 'Активных записей нет.'], ['Asosiy sahifadan xizmat tanlang!', 'Выберите услугу на главной!'],
    ['daqiqadan keyin', 'минут'], ['soatdan keyin', 'ч.'], ['Bordingizmi?', 'Вы были?'], ['Ha', 'Да'], ['Yo\'q', 'Нет'],
    ['Depozitni to\'lash', 'Оплатить депозит'], ['Depozit to\'langan:', 'Депозит оплачен:'], ['Ko\'chirish', 'Перенести'], ['Kalendar', 'Календарь'],
    ['Baholash', 'Оценить'], ['Izoh', 'Комментарий'], ['Qayta bron', 'Записаться снова'], ['Bekor qilindi', 'Отменено'], ['Muddati o\'tdi', 'Истёк срок'],
    ['Bronni bekor qilasizmi?', 'Отменить запись?'], ['Bron bekor qilindi', 'Запись отменена'],
    ['Xizmatni baholang', 'Оцените услугу'], ['Fikringizni yozing (ixtiyoriy)', 'Напишите отзыв (необязательно)'], ['Bahoni tanlang', 'Выберите оценку'],
    ['Rahmat! Bahoyingiz qabul qilindi ⭐', 'Спасибо! Ваша оценка принята ⭐'],
    // --- Profil
    ['Mijoz rejimi', 'Режим клиента'], ['Biznes rejimi', 'Режим бизнеса'], ['Hozir biznesingizni boshqaryapsiz.', 'Сейчас вы управляете бизнесом.'],
    ['Biznesingiz bormi? Bronlarni qabul qilish uchun biznes rejimiga o\'ting.', 'Есть бизнес? Перейдите в режим бизнеса, чтобы принимать записи.'],
    ['Mijoz rejimiga qaytish', 'Вернуться в режим клиента'], ['Biznes rejimiga o\'tish', 'Перейти в режим бизнеса'],
    ['Ma\'lumotlarim', 'Мои данные'], ['Saqlandi ✅', 'Сохранено ✅'], ['Til / Язык', 'Язык'],
    ['Do\'stlarni taklif qiling', 'Пригласите друзей'], ['Taklif qilgan do\'stingiz o\'z biznesini qo\'shsa, sizga', 'Если приглашённый друг добавит свой бизнес, вы получите'], ['+7 kun', '+7 дней'], ['bepul reklama bonusi beriladi.', 'бесплатной рекламы.'],
    ['Taklif qilinganlar:', 'Приглашено:'], ['Bonus kunlar:', 'Бонусные дни:'], ['Havolani ulashish', 'Поделиться ссылкой'], ['Havola nusxalandi', 'Ссылка скопирована'],
    ['Ma\'lumotlaringiz faqat bron qilgan biznesga ko\'rinadi.', 'Ваши данные видны только бизнесу, в который вы записались.'], ['taklif havolasini nusxalash', 'скопировать ссылку-приглашение'],
    ['Admin panel', 'Админ-панель'],
    // --- Pro
    ['Navbat Pro', 'Navbat Pro'], ['Uzaytirish', 'Продлить'], ['Pro\'ga o\'tish', 'Перейти на Pro'], ['Pro berish', 'Выдать Pro'], ['Faol:', 'Активно до:'],
    ['Cheksiz usta va rasmlar · aksiya · sodiqlik dasturi · depozit · ko\'p biznes', 'Больше мастеров и фото · акции · лояльность · депозит · несколько бизнесов'],
    ['Cheksiz ustalar (', 'Больше мастеров (до '], ['tagacha)', ')'], ['tagacha rasm', 'фото'], ['tagacha biznes', 'бизнесов'],
    ['Aksiya va chegirmalar', 'Акции и скидки'], ['Sodiqlik dasturi («har 5-tashrif bepul»)', 'Программа лояльности («каждый 5-й визит бесплатно»)'],
    ['Depozit olish', 'Приём депозита'], ['(to\'lov tizimi ulangandan keyin)', '(после подключения платёжной системы)'],
    ['Sotib olish', 'Купить'], ['Pro faollashtirilmoqda…', 'Pro активируется…'],
    // --- Biznes egasi
    ['Siz hali biznes qo\'shmagansiz.', 'Вы ещё не добавили бизнес.'], ['Biznes qo\'shish', 'Добавить бизнес'], ['Yangi biznes qo\'shish', 'Добавить новый бизнес'], ['Yangi biznes', 'Новый бизнес'],
    ['bron tasdiqlashni kutmoqda', 'записей ждут подтверждения'], ['Bu kunga bronlar yo\'q', 'На этот день записей нет'],
    ['Tasdiqlash', 'Подтвердить'], ['Rad etish', 'Отклонить'], ['Keldi', 'Пришёл'], ['Aniqmi?', 'Уверены?'], ['marta kelmagan', 'раз не приходил'], ['Mijoz', 'Клиент'],
    ['Biznes yaratildi! Endi xizmat qo\'shing', 'Бизнес создан! Теперь добавьте услуги'],
    ['Saqlagandan keyin xizmatlar va ish vaqtini qo\'shing — shundan so\'ng biznes mijozlarga ko\'rinadi.', 'После сохранения добавьте услуги и часы работы — тогда бизнес станет виден клиентам.'],
    ['Xizmat qo\'shilmaguncha biznes mijozlarga ko\'rinmaydi.', 'Пока нет услуг, бизнес не виден клиентам.'],
    ['Xizmat qo\'shish', 'Добавить услугу'], ['Xizmatni tahrirlash', 'Редактировать услугу'], ['Yangi xizmat', 'Новая услуга'], ['Xizmat o\'chirilsinmi?', 'Удалить услугу?'],
    ['Davomiyligi (daq)', 'Длительность (мин)'], ['Narxi (so\'m)', 'Цена (сум)'], ['Soch olish', 'Стрижка'],
    ['Ustalar qo\'shilsa, mijoz ustani tanlaydi va har birining alohida jadvali bo\'ladi.', 'Если добавить мастеров, клиент выберет мастера, у каждого свой график.'],
    ['Bepul tarifda', 'На бесплатном тарифе до'], ['tagacha.', '.'], ['Usta qo\'shish', 'Добавить мастера'], ['Ustani tahrirlash', 'Редактировать мастера'], ['Yangi usta', 'Новый мастер'], ['Usta o\'chirilsinmi?', 'Удалить мастера?'],
    ['ish vaqti', 'график'], ['Barber, Stilist, Shifokor…', 'Барбер, стилист, врач…'], ['Belgi (emoji)', 'Значок (эмодзи)'],
    ['Rasmlar', 'Фото'], ['Birinchi rasm muqova bo\'ladi.', 'Первое фото станет обложкой.'], ['Rasm qo\'shish', 'Добавить фото'], ['Rasm qo\'shildi ✅', 'Фото добавлено ✅'], ['Rasm o\'chirilsinmi?', 'Удалить фото?'],
    ['Ish vaqti saqlandi ✅', 'График сохранён ✅'], ['Dam olish kunlari', 'Выходные дни'], ['Olib tashlash', 'Убрать'],
    ['Bayram yoki ta\'til kunlarini yoping — shu kuni bron qabul qilinmaydi.', 'Закройте праздничные дни — в эти дни записи не принимаются.'],
    ['Biznes ma\'lumotlari va Pro imkoniyatlar', 'Данные бизнеса и возможности Pro'], ['Biznesni o\'chirish', 'Удалить бизнес'], ['Biznes o\'chirilsinmi? Mijozlarga ko\'rinmay qoladi.', 'Удалить бизнес? Он перестанет быть виден клиентам.'], ['O\'chirildi', 'Удалено'],
    ['Biznes nomi *', 'Название бизнеса *'], ['Biznes nomi', 'Название бизнеса'], ['Joriy joylashuvni belgilash', 'Указать текущее местоположение'], ['Joylashuv belgilangan ✓ (yangilash)', 'Местоположение указано ✓ (обновить)'], ['Joylashuv belgilandi ✓ (saqlashni unutmang)', 'Местоположение указано ✓ (не забудьте сохранить)'],
    ['Vaqt qadami', 'Шаг времени'], ['Ish joylari (ustasiz)', 'Рабочие места (без мастеров)'], ['Eng kam oldindan (daq)', 'Мин. заранее (мин)'], ['Necha kun oldinga', 'На сколько дней вперёд'],
    ['Mijoz bekor qila olish muddati (boshlanishidan necha daq oldin)', 'Клиент может отменить (за сколько минут до начала)'],
    ['Bronlarni avtomatik tasdiqlash', 'Автоматически подтверждать записи'], ['Mijozlarga ko\'rinsin', 'Показывать клиентам'],
    ['Aksiya, sodiqlik, depozit', 'Акция, лояльность, депозит'], ['Aksiya nomi', 'Название акции'], ['Qishki chegirma', 'Зимняя скидка'], ['Chegirma (%)', 'Скидка (%)'], ['Tugash sanasi', 'Дата окончания'],
    ['Faqat birinchi tashrif uchun', 'Только для первого визита'], ['Sodiqlik: har necha tashrif bepul (0 = o\'chiq)', 'Лояльность: каждый какой визит бесплатно (0 = выкл.)'],
    ['Depozit (%, 0 = o\'chiq)', 'Депозит (%, 0 = выкл.)'], [' — to\'lov tizimi sozlanmagan', ' — платёжная система не настроена'],
    ['Chegirmalar, "har 5-tashrif bepul" dasturi va bron depoziti Pro obunada ochiladi.', 'Скидки, программа «каждый 5-й визит бесплатно» и депозит доступны в подписке Pro.'],
    ['Sharhga javob', 'Ответ на отзыв'], ['Javobingiz', 'Ваш ответ'], ['Javobni o\'zgartirish', 'Изменить ответ'], ['Javob yozish', 'Ответить'], ['Sharhlar yo\'q', 'Отзывов нет'],
    ['Reklama biznesingizni kategoriya va bosh sahifada', 'Реклама показывает ваш бизнес в категории и на главной'], ['eng tepada', 'в самом верху'], ['«Reklama» belgisi bilan ko\'rsatadi. To\'lov Telegram Stars orqali.', 'с пометкой «Реклама». Оплата через Telegram Stars.'],
    ['Taklif uchun berilgan', 'Начислено за приглашение'], ['Reklama faollashtirildi', 'Реклама активирована'], ['Reklama faollashtirilmoqda…', 'Реклама активируется…'], ['kun', 'дн.'],
    ['Tasdiqlangan belgi', 'Значок «Подтверждено»'], ['Tasdiqlangan bizneslar «✓» belgisi bilan ko\'rinadi va mijozlar ishonchi oshadi. Admin tekshiradi.', 'Подтверждённые бизнесы отмечены «✓», это повышает доверие клиентов. Проверяет администратор.'],
    ['Biznesingiz tasdiqlangan', 'Ваш бизнес подтверждён'], ['So\'rov yuborilgan, admin ko\'rib chiqadi', 'Заявка отправлена, администратор рассмотрит'], ['So\'rov yuborish', 'Отправить заявку'], ['So\'rov yuborildi ✅', 'Заявка отправлена ✅'],
    ['Havola:', 'Ссылка:'], ['Faol bronlar', 'Активные записи'],
    // --- Statistika
    ['Bugungi bronlar', 'Записи сегодня'], ['Kelgusi bronlar', 'Предстоящие записи'], ['Xizmat ko\'rsatildi (30 kun)', 'Оказано услуг (30 дней)'], ['Daromad (30 kun)', 'Доход (30 дней)'], ['Kelmaganlar (30 kun)', 'Неявки (30 дней)'],
    ['So\'nggi 7 kun', 'Последние 7 дней'], ['Mashhur xizmatlar', 'Популярные услуги'], ['Hali ma\'lumot yo\'q', 'Данных пока нет'], ['Noyob mijozlar:', 'Уникальных клиентов:'], ['Avval biznes qo\'shing', 'Сначала добавьте бизнес'],
    // --- Admin
    ['Foydalanuvchi', 'Пользователей'], ['Biznes', 'Бизнес'], ['Bugungi bron', 'Записей сегодня'], ['Reklamadagi', 'В рекламе'], ['Stars tushum', 'Выручка Stars'],
    ['Shikoyatlar', 'Жалобы'], ['Sharhni yashirish', 'Скрыть отзыв'], ['Sharh:', 'Отзыв:'], ['Blokdan chiqarish', 'Разблокировать'], ['bloklangan', 'заблокирован'], ['reklama', 'реклама'], ['egasi', 'владелец'],
    ['tasdiqlash so\'raldi', 'запрошено подтверждение'], ['Olib tashlash', 'Убрать'], ['Egasini bloklash', 'Заблокировать владельца'], ['Egasini bloklaysizmi?', 'Заблокировать владельца?'], ['Bloklandi', 'Заблокировано'],
    ['Necha kun reklama?', 'На сколько дней реклама?'], ['Necha kun Pro?', 'На сколько дней Pro?'], ['Berildi', 'Выдано'], ['Biznes nomi', 'Название бизнеса'],
    // --- Tizim
    ['Bu ilova Telegram ichida ochilishi kerak.', 'Приложение нужно открывать внутри Telegram.'], ['Qayta urinish', 'Повторить'],
    ['Internet bilan muammo. Qayta urinib ko\'ring.', 'Проблема с интернетом. Попробуйте ещё раз.'],
    ['Joylashuv qo\'llab-quvvatlanmaydi', 'Геолокация не поддерживается'], ['Joylashuvga ruxsat berilmadi', 'Нет доступа к геолокации'],
    ['Navbat — onlayn bron ilovasi 📅', 'Navbat — приложение для онлайн-записи 📅'], ['onlayn bron', 'онлайн-запись'],
    // --- Server xatolari (API)
    ['Avtorizatsiya talab qilinadi. Botdan oching.', 'Требуется авторизация. Откройте через бота.'], ['Hisobingiz bloklangan.', 'Ваш аккаунт заблокирован.'],
    ['Biznes topilmadi', 'Бизнес не найден'], ['Xizmat topilmadi', 'Услуга не найдена'], ['Usta topilmadi', 'Мастер не найден'], ['Bron topilmadi', 'Запись не найдена'], ['Sharh topilmadi', 'Отзыв не найден'], ['Rasm topilmadi', 'Фото не найдено'],
    ['Bu vaqt band bo\'lib qoldi. Boshqa vaqtni tanlang.', 'Это время уже занято. Выберите другое.'], ['Bu vaqt band. Boshqa vaqtni tanlang.', 'Это время занято. Выберите другое.'],
    ['Bu vaqtda sizda boshqa bron bor', 'В это время у вас другая запись'], ['O\'z biznesingizga bron qila olmaysiz', 'Нельзя записаться в собственный бизнес'],
    ['Ketma-ket kelmaganingiz sababli bron vaqtincha cheklangan. Qo\'llab-quvvatlashga murojaat qiling.', 'Из-за неявок запись временно ограничена. Обратитесь в поддержку.'],
    ['Bir vaqtda', 'Одновременно'], ['tadan ortiq faol bron qilib bo\'lmaydi', 'активных записей — максимум'],
    ['Boshlanishiga', 'За'], ['daqiqadan kam qolganda bekor qilib bo\'lmaydi. Biznes bilan bog\'laning.', 'мин до начала отмена недоступна. Свяжитесь с бизнесом.'], ['daqiqadan kam qolganda ko\'chirib bo\'lmaydi', 'мин до начала перенос недоступен'],
    ['Bu bronni bekor qilib bo\'lmaydi', 'Эту запись нельзя отменить'], ['Bu bronni ko\'chirib bo\'lmaydi', 'Эту запись нельзя перенести'], ['Bu bron allaqachon yopilgan', 'Эта запись уже закрыта'], ['Bron vaqti hali kelmagan', 'Время записи ещё не наступило'],
    ['Biznes hozir bron qabul qilmaydi', 'Бизнес сейчас не принимает записи'],
    ['Faqat xizmatdan foydalangandan keyin baholash mumkin', 'Оценить можно только после получения услуги'], ['Baho 1 dan 5 gacha bo\'lishi kerak', 'Оценка должна быть от 1 до 5'],
    ['Juda ko\'p so\'rov. Biroz kuting.', 'Слишком много запросов. Подождите немного.'], ['Server xatosi', 'Ошибка сервера'],
    ['Sana noto\'g\'ri', 'Неверная дата'], ['Vaqt noto\'g\'ri', 'Неверное время'], ['Telefon raqami noto\'g\'ri', 'Неверный номер телефона'], ['Kategoriya noto\'g\'ri', 'Неверная категория'],
    ['belgi bo\'lishi kerak', 'символов'], ['oralig\'ida butun son kiriting', ': введите целое число в этом диапазоне'], ['noto\'g\'ri', 'неверно'],
    ['Faol', 'Активна'], ['Bepul tarifda 1 ta biznes. Ko\'proq uchun Pro obunaga o\'ting.', 'На бесплатном тарифе 1 бизнес. Для большего перейдите на Pro.'],
    ['Pro obunaga o\'ting', 'перейдите на Pro'], ['Ko\'proq uchun Pro obunaga o\'ting.', 'Для большего перейдите на Pro.'], ['Aksiya, sodiqlik va depozit — Pro obuna imkoniyati', 'Акции, лояльность и депозит доступны в подписке Pro'],
    ['Faol', 'Активна'], ['ta faol bron bor. Avval ularni yakunlang yoki bekor qiling.', 'активных записей. Сначала завершите или отмените их.'], ['Bu kunda', 'В этот день'],
    ['Faqat JPG, PNG yoki WEBP rasm qabul qilinadi', 'Принимаются только JPG, PNG или WEBP'], ['Rasm yuborilmadi', 'Фото не отправлено'],
    ['To\'lov muddati tugagan. Qayta bron qiling.', 'Срок оплаты истёк. Запишитесь заново.'], ['To\'lov tizimi sozlanmagan', 'Платёжная система не настроена'], ['Bot sozlanmagan', 'Бот не настроен'],
    ['Tarif topilmadi', 'Тариф не найден'], ['Bonus kunlaringiz:', 'Ваши бонусные дни:'], ['Ruxsat yo\'q', 'Нет доступа'],
    // --- Bot xabarlari
    ['Salom,', 'Привет,'], ['barcha xizmatlarga onlayn bron qiling: sartaroshxona, klinika, avto servis va boshqalar.', 'записывайтесь онлайн на любые услуги: барбершоп, клиника, автосервис и другое.'],
    ['Vaqtni tanlang', 'Выберите время'], ['Baholang', 'Оценивайте'], ['O\'z biznesingizni qo\'shing', 'Добавьте свой бизнес'],
    ['Navbat ilovasini ochish', 'Открыть приложение Navbat'], ['Ilovani ochish uchun /start ni bosing.', 'Нажмите /start, чтобы открыть приложение.'], ['Ochish', 'Открыть'],
    ['Yordam', 'Помощь'], ['Ilovani ochish uchun /start', 'Открыть приложение: /start'], ['Bronlaringiz: ilova → «Bronlarim»', 'Ваши записи: приложение → «Мои записи»'],
    ['Biznes qo\'shish: ilova → Profil → «Biznes rejimi»', 'Добавить бизнес: приложение → Профиль → «Режим бизнеса»'], ['Reklama: Biznes → Reklama (Telegram Stars)', 'Реклама: Бизнес → Реклама (Telegram Stars)'],
    ['Muammo bo\'lsa, ilovadagi Profil bo\'limidan yozing.', 'Если возникла проблема, напишите из раздела «Профиль» в приложении.'],
    ['Yangi bron', 'Новая запись'], ['tasdiqlash kerak', 'нужно подтверждение'], ['Usta:', 'Мастер:'], ['Depozit to\'langan:', 'Депозит оплачен:'],
    ['Broningiz tasdiqlandi', 'Ваша запись подтверждена'], ['Afsus, bron bekor qilindi', 'К сожалению, запись отменена'], ['Depozit qaytarilishi uchun biznes bilan bog\'laning.', 'Для возврата депозита свяжитесь с бизнесом.'],
    ['Boshqa vaqtni tanlashingiz mumkin.', 'Вы можете выбрать другое время.'], ['Mijoz bronni bekor qildi', 'Клиент отменил запись'], ['Bron ko\'chirildi', 'Запись перенесена'], ['Tasdiqlash kerak', 'Нужно подтверждение'],
    ['Mijoz kelmadi deb belgilandi', 'Клиент отмечен как не пришедший'], ['Bo\'sh vaqt chiqdi!', 'Освободилось время!'], ['Tezroq band qiling', 'Успейте записаться'], ['Bron qilish', 'Записаться'],
    ['xizmatini baholang', ': оцените услугу'], ['Yangi baho:', 'Новая оценка:'],
    ['Eslatma:', 'Напоминание:'], ['1 soat ichida broningiz bor', 'через 1 час у вас запись'], ['Depozit to\'lanmagani uchun bron bekor qilindi. Qayta urinib ko\'ring.', 'Запись отменена, так как депозит не оплачен. Попробуйте снова.'],
    ['ga bordingizmi?', ': вы были?'], ['Ha, bordim', 'Да, был(а)'],
    ['Bronni bekor qilib bo\'lmaydi', 'Запись нельзя отменить'], ['Rahmat! Endi xizmatni baholang 👇', 'Спасибо! Теперь оцените услугу 👇'], ['Tushunarli, bu bron «kelmadi» deb belgilandi.', 'Понятно, запись отмечена как «не пришёл».'],
    ['Rahmat! Bahoyingiz:', 'Спасибо! Ваша оценка:'], ['Izoh qoldirmoqchimisiz?', 'Хотите оставить комментарий?'], ['Izoh yozish', 'Написать комментарий'],
    ['Reklama faollashtirildi!', 'Реклама активирована!'], ['Biznesingiz', 'Ваш бизнес'], ['kun davomida ro\'yxat tepasida chiqadi.', 'дн. будет показываться вверху списка.'],
    ['Navbat Pro faollashtirildi!', 'Navbat Pro активирован!'], ['kun davomida barcha imkoniyatlar ochiq: cheksiz ustalar va rasmlar, aksiya, sodiqlik dasturi, depozit.', 'дн. доступны все возможности: больше мастеров и фото, акции, лояльность, депозит.'],
    ['Depozit qabul qilindi!', 'Депозит принят!'], ['Biznes tasdiqlashini kuting', 'Дождитесь подтверждения бизнесом'],
    ['Siz taklif qilgan biznes ro\'yxatdan o\'tdi!', 'Приглашённый вами бизнес зарегистрировался!'], ['Sizga +7 kun bepul reklama bonusi qo\'shildi (Biznes → Reklama).', 'Вам начислено +7 дней бесплатной рекламы (Бизнес → Реклама).'],
    ['To\'lovni qayta ishlashda muammo. Admin bilan bog\'laning, to\'lovingiz saqlangan.', 'Проблема при обработке платежа. Свяжитесь с админом, ваш платёж сохранён.'],
    ['Bron muddati tugagan, lekin to\'lov qabul qilingan. Admin bilan bog\'laning.', 'Срок записи истёк, но платёж принят. Свяжитесь с админом.'],
    ['Pro obunani', 'Подписку Pro'],
    // --- Qisqa umumiy (oxirgi)
    ['Bekor qilish', 'Отмена'], ['Bekor', 'Отмена'], ['Yaqinda', 'Скоро'],
    ['Ish joylari', 'Рабочие места'], ['Usta', 'Мастер'], ['Rasm', 'Фото'], ['Tahrirlash', 'Редактировать']
  ];
  // Qisqa (6 belgidan kam) iboralar faqat to'liq mos kelganda ishlaydi
  var longP = [], i;
  for (i = 0; i < P.length; i++) { if (P[i][0].length >= 6) longP.push(P[i]); else if (!(P[i][0] in X)) X[P[i][0]] = P[i][1]; }
  longP.sort(function (a, b) { return b[0].length - a[0].length; });
  var RX = [
    [/(\d[\d\s]*?)\s*so'm dan/g, 'от $1 сум'], [/(\d)\s*daq(?![a-z])/g, '$1 мин'], [/(\d)\s*so'm(?![a-z])/g, '$1 сум'], [/\bso'm(?![a-z])/g, 'сум'], [/(\d)\s*km(?![a-z])/g, '$1 км'],
    [/\bToshkent\b/g, 'Ташкент'], [/Har (\d+)-tashrif bepul/g, 'Каждый $1-й визит бесплатно'], [/(\d+) baho\b/g, '$1 оценок'], [/· Faol\b/g, '· Активен'], [/· O'chirilgan/g, '· Отключён'], [/(\d+) ta\b/g, '$1'], [/(\d+) marta\b/g, '$1 раз'], [/(\d+) kun\b/g, '$1 дн.'], [/(\d+) soat\b/g, '$1 ч.']
  ];
  function has(k) { return Object.prototype.hasOwnProperty.call(X, k); }
  function one(s) {
    var m = s.match(/^(\s*)([\s\S]*?)(\s*)$/), core = m[2];
    if (!core) return s;
    if (has(core)) return m[1] + X[core] + m[3];
    var mm = core.match(/^([^A-Za-z\u0400-\u04FF']*)([\s\S]*?)([^A-Za-z\u0400-\u04FF']*)$/);
    if (mm[2] && has(mm[2])) return m[1] + mm[1] + X[mm[2]] + mm[3] + m[3];
    for (var k = 0; k < longP.length; k++) { if (core.indexOf(longP[k][0]) >= 0) core = core.split(longP[k][0]).join(longP[k][1]); }
    for (var r = 0; r < RX.length; r++) core = core.replace(RX[r][0], RX[r][1]);
    return m[1] + core + m[3];
  }
  function tr(s) { return s ? String(s).split('\n').map(one).join('\n') : s; }
  return { tr: tr };
})();
