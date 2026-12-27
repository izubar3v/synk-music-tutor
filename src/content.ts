import grids from './recordings.json' with { type: 'json' }
import type { Grid } from './tempo'
import { german } from './german'
export type Language = 'en' | 'de'
export type Track = {
  name: string
  genre: string
  bpm: number
  key?: string
  grid?: Grid
  split?: boolean
  method?: 'manual' | 'ai' | 'bands'
}
export const tracks: Track[] = [
  { name: 'NIGHT SHIFT', genre: 'Hard techno', bpm: 160 },
  { name: 'AFTERIMAGE', genre: 'Melodic techno', bpm: 145 },
  { name: 'REDLINE', genre: 'Hardcore', bpm: 180 },
  ...grids.map((grid, i) => ({
    name: ['САМОЛЕТ', 'COLD LINE', 'UROBOROS', 'UK74R1408024'][i],
    genre: ['ТРАВМА, Lida, Валерия', 'DJ MALDITO, ATLANTIDA', 'Virtuals · The Scooby Snaks', 'Aleksi Perala'][
      i
    ],
    key: 'local-' + i,
    bpm: grid.bpm,
    grid,
    split: true,
  })),
]
export type Word = {
  lang: Language
  reading?: string
  id: string
  topic: string
  level: string
  en: string
  ru: string
  accept: string[]
  example: string
  translation: string
  gap: string
  full: string
  note: string
  wrong: string[]
}
export const themes: string[] = []
export const words: Word[] = []
function pack(topic: string, level: string, lines: string, lang: Language = 'en') {
  themes.push(topic)
  const start = words.length
  lines
    .trim()
    .split('\n')
    .forEach((line) => {
      const [key, ru, ...fields] = line.split('|')
      const reading = lang === 'de' ? fields.shift() : undefined
      const [example, translation, gap, full, note, distractors] = fields
      const [en, ...alts] = key.split('/')
      const id = (lang === 'de' ? 'de:' : '') + en.replaceAll(' ', '-')
      words.push({
        lang,
        reading,
        id,
        topic,
        level,
        en,
        ru,
        example,
        translation,
        gap,
        full,
        note,
        accept: [en, ...alts],
        wrong: [...distractors].map((n) => String(start + Number(n) - 1)),
      })
    })
}
pack(
  'Монтаж и дедлайны',
  'B1',
  `
run out of|исчерпать запас чего-либо|We might run out of time.|У нас может закончиться время.|Charge the camera before we ___ power.|Заряди камеру, пока у нас не закончился заряд.|После of укажи, что заканчивается.|23
put off|отложить на потом|We had to put off the shoot.|Нам пришлось отложить съёмку.|Don't ___ the meeting until Friday.|Не откладывай встречу до пятницы.|Put off переносит действие на более поздний срок.|14
figure out|разобраться, понять|I can't figure out this effect.|Я не могу разобраться с этим эффектом.|Can you ___ why the sound is missing?|Можешь понять, почему пропал звук?|После figure out можно поставить вопросительное слово.|15
cut down on|сократить количество|Let's cut down on visual effects.|Давай сократим количество визуальных эффектов.|I'm trying to ___ screen time.|Я пытаюсь сократить время у экрана.|Перед тем, чего станет меньше, нужно on.|23
keep up with|успевать за|I can't keep up with the edits.|Я не успеваю за правками.|It's hard to ___ all the updates.|Трудно успевать за всеми обновлениями.|With связывает глагол с тем, за кем или чем нужно успевать.|12
`,
)
pack(
  'Аэропорт и поездка',
  'B1',
  `
check in|зарегистрироваться на рейс|We can check in online.|Мы можем зарегистрироваться онлайн.|Use your passport to ___ for the flight.|Зарегистрируйся на рейс по паспорту.|Для рейса добавь for the flight.|24
take off|взлететь|The plane will take off soon.|Самолёт скоро взлетит.|The jet needs a longer runway to ___.|Реактивному самолёту нужна более длинная полоса для взлёта.|Подлежащее — самолёт.|13
get around|передвигаться по городу|We get around by bus.|Мы ездим по городу на автобусе.|Is it easy to ___ London by bike?|Легко ли передвигаться по Лондону на велосипеде?|После around можно назвать город.|12
see off|проводить в дорогу|Let's see off our guests.|Давай проводим гостей.|We went to the station to ___ our friends.|Мы пришли на вокзал проводить друзей.|С местоимением говори see them off.|23
stop over|сделать остановку в пути|We often stop over in Rome.|Мы часто останавливаемся по пути в Риме.|Let's ___ in Doha for one night between flights.|Давай между рейсами переночуем в Дохе.|Это промежуточная остановка в поездке.|24
`,
)
pack(
  'Рабочие встречи',
  'B1',
  `
bring up|поднять тему|Can I bring up a concern?|Можно высказать опасение?|I'd like to ___ the issue of unpaid overtime.|Хочу поднять вопрос неоплаченных переработок.|Bring up вводит тему разговора.|25
take notes|вести записи|I always take notes in class.|На занятиях я всегда веду записи.|Please ___ so we have a written record.|Пожалуйста, делай записи, чтобы у нас остался конспект.|Notes обычно во множественном числе.|14
wrap up|завершить|Let's wrap up the session.|Давайте завершим занятие.|We need to ___ the meeting and go home.|Нам нужно закончить встречу и пойти домой.|Так говорят о завершении дела.|24
speak up|говорить громче|Could you speak up a little?|Можешь говорить чуть громче?|Please ___ so the people at the back can hear you.|Говори громче, чтобы тебя было слышно на задних рядах.|Up указывает на увеличение громкости.|12
join in|присоединиться к занятию|Everyone can join in.|Все могут присоединиться.|Grab a chair and ___ the group discussion.|Бери стул и присоединяйся к обсуждению.|После in можно назвать занятие.|24
`,
)
pack(
  'Деньги и покупки',
  'B1',
  `
save up for|копить на|I want to save up for a bike.|Я хочу накопить на велосипед.|I put money aside each week to ___ a laptop.|Я откладываю деньги каждую неделю, чтобы накопить на ноутбук.|For вводит цель накопления.|35
pay back|вернуть долг|I must pay back the loan.|Я должен вернуть кредит.|When can you ___ the money I lent you?|Когда ты сможешь вернуть деньги, которые я тебе одолжил?|Back означает возврат.|34
sell out|полностью распродаться|These tickets sell out fast.|Эти билеты быстро раскупают.|All seats may ___ before noon.|До полудня все места могут раскупить.|Билеты сами выступают подлежащим.|12
try on|примерить|Can I try on this jacket?|Можно примерить эту куртку?|Use the fitting room to ___ both sizes.|Примерь оба размера в примерочной.|С местоимением говори try it on.|23
add up|суммировать|Let's add up the prices.|Давай сложим цены.|Use a calculator to ___ the figures in this column.|Сложи числа в этом столбце на калькуляторе.|Так говорят о сложении нескольких чисел.|34
`,
)
pack(
  'Друзья и общение',
  'B1',
  `
get along with/get on with|ладить с|I get along with my cousins.|Я лажу с двоюродными братьями и сёстрами.|We never argue because I ___ my flatmates.|Мы никогда не спорим, я лажу с соседями.|With вводит человека.|35
stay in touch/keep in touch|поддерживать связь|Let's stay in touch after camp.|Будем на связи после лагеря.|We use video calls to ___ across continents.|Мы общаемся по видеосвязи, чтобы поддерживать связь на разных континентах.|Сохрани предлог in.|14
make up|помириться|They always make up quickly.|Они всегда быстро мирятся.|We both said sorry and decided to ___.|Мы оба извинились и решили помириться.|Здесь речь о мире после ссоры.|14
count on|рассчитывать на|You can count on me.|Можешь на меня рассчитывать.|I know I can ___ your support in a crisis.|Я знаю, что в кризис могу рассчитывать на твою поддержку.|On нужен перед источником поддержки.|25
hang out|проводить время вместе|We hang out at the park.|Мы проводим время вместе в парке.|Which café do you like to ___ in after school?|В каком кафе вам нравится проводить время после школы?|Разговорное выражение для неформальных встреч.|14
`,
)
pack(
  'Учёба и экзамены',
  'B1',
  `
hand in|сдать работу|Please hand in your reports.|Пожалуйста, сдайте отчёты.|You must ___ your paper to the examiner at the door.|Нужно сдать работу экзаменатору у двери.|Это передача готовой работы.|35
look up|найти в справочнике|I often look up new terms.|Я часто ищу новые термины в словаре.|Use this dictionary to ___ the word's origin.|Найди происхождение слова в этом словаре.|Для местоимения используй look it up.|14
catch up on|наверстать|I need to catch up on reading.|Мне нужно наверстать чтение.|After a week away, I must ___ the lessons I missed.|После недели отсутствия мне нужно наверстать пропущенные уроки.|On вводит пропущенный материал.|15
drop out of|бросить учёбу|He may drop out of college.|Он может бросить колледж.|She left before graduation, choosing to ___ medical school.|Она ушла до выпуска, решив бросить медицинский институт.|Of ставится перед названием учебного заведения.|12
learn by heart|выучить наизусть|Which lines should I learn by heart?|Какие строки мне нужно выучить наизусть?|This is the poem we must ___ and recite without notes.|Это стихотворение нужно выучить наизусть и прочитать без подсказок.|В выражении by heart нет артикля.|34
`,
)
pack(
  'Цифровая жизнь',
  'B1',
  `
log in/sign in|войти в систему|Use your email to log in.|Войди с помощью электронной почты.|Enter your password to ___ to the portal.|Введи пароль, чтобы войти на портал.|Перед названием сервиса идёт to.|23
back up|создать резервную копию|I back up my photos weekly.|Я еженедельно копирую фотографии для сохранности.|Use an external drive to ___ your files before the reset.|Сделай резервную копию файлов на внешнем диске перед сбросом.|Глагол пишется в два слова.|14
scroll down|прокрутить вниз|Scroll down to the map.|Прокрути вниз до карты.|To see the footer, ___ to the bottom of the page.|Чтобы увидеть нижнюю панель, прокрути страницу до конца.|Down задаёт направление.|25
plug in|подключить к питанию|Can you plug in the lamp?|Можешь включить лампу в розетку?|Use the socket by the bed to ___ the charger.|Подключи зарядку к розетке у кровати.|С местоимением говори plug it in.|15
shut down|выключить устройство|Always shut down the PC properly.|Всегда правильно выключай компьютер.|Click the power icon to ___ the computer completely.|Нажми значок питания, чтобы полностью выключить компьютер.|Устройство прекращает работу.|13
`,
)
pack(
  'Дом и быт',
  'B1',
  `
move in|въехать в жильё|We move in on Friday.|Мы въезжаем в пятницу.|The apartment is finally ours and we can ___ tomorrow.|Квартира наконец наша, завтра можем въехать.|In указывает на заселение.|25
throw away|выбросить|Don't throw away the box.|Не выбрасывай коробку.|The milk is sour, so let's ___ the whole carton.|Молоко скисло, давай выбросим весь пакет.|Away означает избавление от вещи.|13
tidy up|навести порядок|I'll tidy up the kitchen.|Я уберу кухню.|Put the toys back to ___ the playroom.|Убери игрушки на места, чтобы привести игровую в порядок.|Речь о порядке в помещении.|15
do the laundry|постирать бельё|I do the laundry on Sundays.|По воскресеньям я стираю.|We need washing powder to ___.|Нам нужен порошок, чтобы постирать бельё.|Перед laundry здесь ставится the.|25
hang up|повесить|I'll hang up my coat.|Я повешу пальто.|Use this hook to ___ your wet jacket.|Повесь мокрую куртку на этот крючок.|Здесь up говорит о размещении вещи на крючке.|14
`,
)
pack(
  'Еда и готовка',
  'B1',
  `
eat out|есть вне дома|We eat out on Fridays.|По пятницам мы едим вне дома.|Let's ___ at that new restaurant tonight.|Давай сегодня поужинаем в том новом ресторане.|Так говорят о еде в заведении.|25
heat up|разогреть|I'll heat up some soup.|Я разогрею суп.|Use the microwave to ___ yesterday's pasta.|Разогрей вчерашнюю пасту в микроволновке.|Up указывает на рост температуры.|35
chop up|мелко нарезать|Please chop up the onion.|Мелко нарежь лук.|Use a sharp knife to ___ the herbs.|Мелко нарежь зелень острым ножом.|Chop обозначает нарезку на кусочки.|14
boil over|убежать при кипении|Milk can boil over fast.|Молоко может быстро убежать.|Lower the heat or the soup will ___ onto the stove.|Убавь огонь, иначе суп убежит на плиту.|Over передаёт движение через край.|13
leave out|не добавлять|Let's leave out the sugar.|Давай не будем добавлять сахар.|For a nut-free version, ___ the almonds entirely.|Чтобы приготовить вариант без орехов, совсем не добавляй миндаль.|Здесь ингредиент исключают.|14
`,
)
pack(
  'Спорт и форма',
  'B1',
  `
warm up|размяться|We warm up before practice.|Мы разминаемся перед тренировкой.|Jog slowly to ___ before the sprint.|Медленно пробегись, чтобы размяться перед спринтом.|Это подготовка к нагрузке.|35
work out|тренироваться|They work out twice a week.|Они тренируются дважды в неделю.|I go to the gym to ___ with weights.|Я хожу в зал тренироваться с отягощениями.|В спортивном контексте это физическая тренировка.|35
give up|сдаться|Don't give up yet.|Пока не сдавайся.|Even after three defeats, we refuse to ___.|Даже после трёх поражений мы отказываемся сдаваться.|Глагол может стоять без дополнения.|45
take part in/participate in|участвовать в|Will you take part in the race?|Ты будешь участвовать в забеге?|Sign up today to ___ our tennis tournament.|Зарегистрируйся сегодня, чтобы участвовать в нашем теннисном турнире.|После part требуется in.|12
fall behind|отстать|Slow runners may fall behind.|Медленные бегуны могут отстать.|Keep pace with the group so you don't ___.|Сохраняй темп группы, чтобы не отстать.|Behind означает позади.|14
`,
)
pack(
  'Музыка и сцена',
  'B1',
  `
turn up|прибавить громкость|Turn up the radio, please.|Прибавь громкость радио, пожалуйста.|I can barely hear the vocals. Can you ___ the volume?|Я едва слышу вокал, можешь прибавить громкость?|Up увеличивает уровень.|25
tune in|настроиться на эфир|Tune in at six.|Включай эфир в шесть.|Listeners can ___ to our live news bulletin tonight.|Вечером слушатели могут подключиться к прямому эфиру новостей.|Перед названием передачи ставим to.|14
sing along|подпевать|We all sing along in the car.|В машине мы все подпеваем.|Read the lyrics and ___ with the band.|Читай слова и подпевай группе.|Along передаёт совместное действие.|14
set up|установить оборудование|Let's set up the lights.|Давай установим свет.|The crew arrived early to ___ the stage equipment.|Команда приехала заранее, чтобы установить сценическое оборудование.|Так готовят технику к работе.|23
fade out|постепенно стихать|The final chords fade out.|Последние аккорды постепенно стихают.|Let the music ___ to silence over ten seconds.|Пусть музыка за десять секунд плавно стихнет.|Out здесь означает исчезновение звука.|23
`,
)
pack(
  'Здоровье и отдых',
  'B1',
  `
get over|оправиться от|It took days to get over the flu.|Понадобилось несколько дней, чтобы оправиться от гриппа.|It took her a month to ___ that illness.|Ей понадобился месяц, чтобы оправиться от той болезни.|После over идёт причина недомогания.|23
lie down|прилечь|I need to lie down.|Мне нужно прилечь.|There's a sofa if you want to ___ for a nap.|Есть диван, если хочешь прилечь и вздремнуть.|Lie не требует прямого дополнения.|13
wake up|проснуться|I wake up at seven.|Я просыпаюсь в семь.|Set an alarm so you ___ before sunrise.|Поставь будильник, чтобы проснуться до рассвета.|Up обозначает выход из сна.|14
take a break/have a break|сделать перерыв|Let's take a break for tea.|Давай прервёмся на чай.|Pause the video to ___ from studying.|Поставь видео на паузу, чтобы отдохнуть от учёбы.|Нужен артикль a перед break.|13
pass out|потерять сознание|He felt he might pass out.|Ему казалось, что он может потерять сознание.|She felt so faint she was about to ___.|У неё так кружилась голова, что она чуть не потеряла сознание.|В этом контексте речь об обмороке.|13
`,
)
pack(
  'Карьера и поиск работы',
  'B2',
  `
apply for|подать заявку на|I plan to apply for an internship.|Планирую подать заявку на стажировку.|Send a CV to ___ this vacancy.|Отправь резюме, чтобы откликнуться на эту вакансию.|For указывает на желаемую должность.|35
turn down|отклонить предложение|Why turn down a promotion?|Зачем отказываться от повышения?|The salary was too low, so I had to ___ their offer.|Зарплата была слишком низкой, поэтому мне пришлось отклонить их предложение.|Down в этом сочетании означает отказ.|35
stand out|выделяться|A portfolio helps you stand out.|Портфолио помогает выделиться.|What makes your CV ___ from hundreds of others?|Чем твоё резюме выделяется среди сотен других?|Для сравнения с другими добавь from.|12
take on|взять на себя|I can take on this role.|Я могу взять на себя эту роль.|Our new manager will ___ responsibility for hiring.|Новый руководитель возьмёт на себя ответственность за найм.|On передаёт принятие обязательства.|35
step down|уйти с поста|Our director will step down.|Наш директор уйдёт с поста.|She plans to ___ as chair after ten years.|Через десять лет на посту она планирует уйти с должности председателя.|As вводит название должности.|12
`,
)
pack(
  'Проекты и решения',
  'B2',
  `
carry out|провести, выполнить|We carry out regular checks.|Мы проводим регулярные проверки.|The lab will ___ a series of tests using the new equipment.|Лаборатория проведёт серию испытаний на новом оборудовании.|Используй с test, research или task.|35
come up with|придумать|Can you come up with a name?|Можешь придумать название?|We need to ___ a fresh idea from scratch.|Нам нужно придумать новую идею с нуля.|With стоит перед результатом.|34
rule out|исключить возможность|We can't rule out delays.|Нельзя исключать задержки.|The evidence lets us ___ human error as a cause.|Улики позволяют исключить человеческую ошибку как причину.|Out исключает один вариант из списка.|15
break down|разбить на части|Let's break down the budget.|Давай разберём бюджет по статьям.|Can we ___ the project into smaller tasks?|Можно разбить проект на небольшие задачи?|Перед частями употребляется into.|13
follow up on|вернуться к вопросу|I'll follow up on your request.|Я вернусь к твоему запросу.|Call the client to ___ yesterday's complaint.|Позвони клиенту, чтобы вернуться ко вчерашней жалобе.|Так продолжают начатое обсуждение.|12
`,
)
pack(
  'Споры и аргументы',
  'B2',
  `
point out|указать на|May I point out a mistake?|Могу я указать на ошибку?|I'd like to ___ that the chart is upside down.|Хочу обратить внимание, что диаграмма перевёрнута.|После out можно поставить that и предложение.|35
back down|уступить в споре|Neither side will back down.|Ни одна сторона не уступит.|Despite the pressure, he refused to ___ from his position.|Несмотря на давление, он отказался уступить свою позицию.|Уступить под давлением — back down.|14
stick to|придерживаться|Please stick to the facts.|Придерживайся фактов, пожалуйста.|We promised to ___ our original agreement.|Мы обещали придерживаться первоначального соглашения.|To связывает глагол с правилом или планом.|25
sum up|подвести итог|Let me sum up our debate.|Позвольте подвести итог спора.|Use one sentence to ___ the main argument.|Изложи главный аргумент в одном предложении.|Sum up означает кратко передать суть.|25
interrupt|перебивать|Please don't interrupt me.|Пожалуйста, не перебивай меня.|Wait until I finish and don't ___ me mid-sentence.|Дождись, пока я закончу, и не перебивай меня на полуслове.|Перед человеком не нужен предлог.|23
`,
)
pack(
  'Эмоции и поддержка',
  'B2',
  `
cheer up|подбодрить|Let's cheer up our teammate.|Давай подбодрим товарища по команде.|I sent a funny clip to ___ my sad friend.|Я послал смешное видео, чтобы развеселить грустного друга.|С местоимением говори cheer him up.|34
calm down|успокоиться|Give me a minute to calm down.|Дай мне минуту успокоиться.|Take a deep breath and ___ before you reply.|Глубоко вдохни и успокойся перед ответом.|Down указывает на спад эмоций.|45
open up|открыться в разговоре|It's hard for me to open up.|Мне трудно открыться.|She finally felt safe enough to ___ about her fears.|Она наконец почувствовала себя достаточно спокойно, чтобы рассказать о страхах.|About вводит личную тему.|14
let down|подвести|I won't let down my team.|Я не подведу команду.|He broke his promise and managed to ___ everyone again.|Он нарушил обещание и снова умудрился всех подвести.|С местоимением говори let them down.|23
put up with|мириться с|I won't put up with insults.|Я не стану терпеть оскорбления.|How can you ___ that constant noise?|Как ты можешь мириться с этим постоянным шумом?|Оба слова up и with обязательны.|13
`,
)
pack(
  'Новости и информация',
  'B2',
  `
find out|выяснить|Let's find out what happened.|Давай выясним, что произошло.|Call the office to ___ whether the report is ready.|Позвони в офис, чтобы выяснить, готов ли отчёт.|Далее возможен косвенный вопрос.|35
come across|случайно наткнуться на|I often come across strange headlines.|Я часто натыкаюсь на странные заголовки.|How did you ___ this rare photo by chance?|Как ты случайно наткнулся на эту редкую фотографию?|Так говорят о неожиданной находке.|45
spread the word|распространить информацию|Help us spread the word.|Помоги нам рассказать об этом другим.|Share this post to ___ about the festival.|Поделись постом, чтобы рассказать о фестивале.|Word здесь в единственном числе.|24
verify|проверить достоверность|Please verify the source.|Пожалуйста, проверь источник.|Check two independent records to ___ the claim.|Сверь две независимые записи, чтобы проверить утверждение.|Verify требует прямого дополнения.|13
leak|слить информацию|Someone could leak the memo.|Кто-то может слить служебную записку.|Who would ___ confidential documents to the press?|Кто мог бы передать конфиденциальные документы прессе?|To указывает, кому передают сведения.|23
`,
)
pack(
  'Экология и ресурсы',
  'B2',
  `
phase out|поэтапно отказаться от|We plan to phase out plastic bags.|Мы планируем постепенно отказаться от пластиковых пакетов.|The city will ___ diesel buses until none remain.|Город поэтапно выведет из эксплуатации все дизельные автобусы.|Здесь важен постепенный отказ.|35
rely on|полагаться на|We rely on clean water.|Мы зависим от чистой воды.|Island homes ___ wind power for electricity.|Дома на острове получают электричество за счёт энергии ветра.|On вводит источник или опору.|14
cut back on|уменьшить расход|We should cut back on fuel.|Нам стоит сократить расход топлива.|Shorter showers help us ___ water use.|Короткий душ помогает сократить расход воды.|On ставится перед тем, что сокращают.|45
dispose of|утилизировать|How do we dispose of batteries?|Как утилизировать батарейки?|Use the marked bin to ___ broken glass safely.|Безопасно утилизируй битое стекло в специальном контейнере.|В этом значении обязателен of.|23
build up|накапливаться|Dust can build up here.|Здесь может накапливаться пыль.|Without ventilation, fumes ___ inside the room.|Без вентиляции в комнате накапливаются испарения.|Здесь количество постепенно растёт.|14
`,
)
pack(
  'Город и дорога',
  'B1',
  `
pull over|съехать на обочину|Let's pull over here.|Давай остановимся у обочины здесь.|The driver had to ___ to let an ambulance pass.|Водителю пришлось съехать на обочину, чтобы пропустить скорую.|Так говорят об остановке у края дороги.|35
head for|направляться к|We should head for the exit.|Нам стоит направиться к выходу.|Follow the signs and ___ the city centre.|Следуй указателям и направляйся к центру города.|For вводит пункт назначения.|14
get off|выйти из транспорта|I get off at the next stop.|Я выхожу на следующей остановке.|Wait for the doors to open before you ___ the tram.|Дождись открытия дверей, прежде чем выйти из трамвая.|Так говорят об автобусе, поезде или трамвае.|14
speed up|ускориться|We can speed up now.|Теперь можно ускориться.|The car began to ___ as it went downhill.|На спуске машина начала ускоряться.|Up указывает на увеличение скорости.|23
cross|пересечь|Let's cross the street.|Давай перейдём улицу.|Use the footbridge to ___ the river.|Перейди реку по пешеходному мосту.|После глагола cross не нужен across.|13
`,
)
pack(
  'Планы и перемены',
  'B2',
  `
look forward to|ждать с нетерпением|I look forward to spring.|Я с нетерпением жду весну.|We miss you and ___ seeing you again.|Мы скучаем и с нетерпением ждём новой встречи с тобой.|После to возможна форма на -ing.|35
end up|в итоге оказаться|Where will we end up?|Где мы в итоге окажемся?|Take the wrong train and you may ___ in another town.|Сядешь не на тот поезд и можешь оказаться в другом городе.|Так описывают неожиданный итог.|14
start over|начать заново|Sometimes you need to start over.|Иногда нужно начать заново.|We lost all our work and had to ___ from scratch.|Вся работа пропала, пришлось начать с нуля.|Over здесь означает повторное начало.|14
adjust to|приспособиться к|It takes time to adjust to change.|Нужно время, чтобы привыкнуть к переменам.|After the move, it took months to ___ the colder climate.|После переезда ушли месяцы на привыкание к более холодному климату.|To указывает на новые условия.|23
go ahead with|приступить к намеченному|We can go ahead with the launch.|Мы можем приступить к запуску.|With approval granted, we can ___ the renovation as planned.|Получив одобрение, мы можем приступить к ремонту по плану.|With вводит утверждённый план.|23
`,
)
for (const [topic, lines] of Object.entries(german)) pack(topic, 'A1', lines, 'de')
export const byId: Record<string, Word> = Object.fromEntries(words.map((w) => [w.id, w]))
for (const w of words) w.wrong = w.wrong.map((i) => words[+i].id)

export const packs = themes.map((topic) => {
  const items = words.filter((w) => w.topic === topic)
  return { topic, items, lang: items[0].lang, level: items[0].level }
})
export const topicsFor = (lang: Language) => packs.filter((p) => p.lang === lang).map((p) => p.topic)
export function stepTopic(lang: Language, current: string, direction: number) {
  const list = topicsFor(lang)
  return list[
    ((current ? list.indexOf(current) : direction < 0 ? 0 : -1) + direction + list.length) % list.length
  ]
}
