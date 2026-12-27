// Five items per round. Keep the German form stable: it is part of the stored ID.
// Form/alternative | Russian | approximate reading | example | translation | gap | translation | tip | distractors
export const german = {
  Приветствия: `
Hallo|Привет|хало́|Hallo, Lena!|Привет, Лена!|___! Ich bin Anna.|Привет! Я Анна.|Лёгкий выдох в начале. Подходит в любое время дня.|35
Guten Morgen|Доброе утро|гу́тэн мо́ргэн|Guten Morgen, Papa!|Доброе утро, папа!|07:00 · ___, Frau Winter!|07:00 · Доброе утро, госпожа Винтер!|Morgen с большой буквы означает «утро».|34
Guten Tag|Добрый день|гу́тэн та́к|Guten Tag, Herr Weber!|Добрый день, господин Вебер!|14:00 · ___, Frau Kunz!|14:00 · Добрый день, госпожа Кунц!|В конце Tag буква g звучит как «к».|24
Guten Abend|Добрый вечер|гу́тэн а́бэнт|Guten Abend, Anna!|Добрый вечер, Анна!|19:00 · ___, Herr Bauer!|19:00 · Добрый вечер, господин Бауэр!|Так здороваются вечером. В конце Abend слышно «т».|23
Gute Nacht|Спокойной ночи|гу́тэ нахт|Gute Nacht, Kinder!|Спокойной ночи, дети!|___, schlaf gut!|Спокойной ночи, спи крепко!|Перед сном говори Gute без n на конце.|23
`,
  Вежливость: `
Danke|Спасибо|да́нкэ|Danke für die Hilfe!|Спасибо за помощь!|___ für den Tee!|Спасибо за чай!|В конце короткое безударное e.|34
Bitte|Пожалуйста|би́тэ|Bitte, hier ist dein Tee.|Пожалуйста, вот твой чай.|___ hilf mir!|Пожалуйста, помоги мне!|Так можно попросить о помощи или ответить на Danke.|45
Entschuldigung|Извините|энтшу́льдигунг|Entschuldigung, wie heißen Sie?|Извините, как Вас зовут?|___, wo ist die Bank?|Извините, где банк?|Произнеси по частям «энт-шу́ль-ди-гунг». В конце один носовой звук.|14
Tschüs/Tschüss|Пока|чюс|Tschüs, Klara!|Пока, Клара!|___, bis morgen!|Пока, до завтра!|Округли губы, как для «у», и произнеси «и». Можно писать Tschüss.|12
Auf Wiedersehen|До свидания|ауф ви́дазе́эн|Auf Wiedersehen, Frau Kunz!|До свидания, госпожа Кунц!|Danke und ___!|Спасибо и до свидания!|Wieder значит «снова», sehen — «видеть».|23
`,
  Знакомство: `
Ich heiße|Меня зовут|ихь ха́йсэ|Ich heiße Anna.|Меня зовут Анна.|___ Klara.|Меня зовут Клара.|В heiße буквы ei дают «ай», а ß звучит как «с».|24
Wie heißen Sie|Как Вас зовут|ви ха́йсэн зи|Wie heißen Sie?|Как Вас зовут?|Entschuldigung! ___?|Извините! Как Вас зовут?|Вежливое Sie пиши с большой буквы. Wie значит «как».|15
Das ist|Это|дас ист|Das ist meine Schwester.|Это моя сестра.|___ mein Vater.|Это мой отец.|Так представляют другого человека.|24
Wer ist das|Кто это|вэр ист дас|Wer ist das?|Кто это?|___? — Meine Mutter.|Кто это? — Моя мама.|Wer значит «кто», wie — «как».|13
Freut mich|Очень приятно|фройт михь|Freut mich, Anna!|Очень приятно, Анна!|Ich bin Finn. — ___!|Я Финн. — Очень приятно!|В freut сочетание eu читается как «ой».|24
`,
  'О себе': `
Ich bin|Я (являюсь)|ихь бин|Ich bin Finn.|Я Финн.|___ sechzehn Jahre alt.|Мне шестнадцать лет.|Для возраста используй bin, а не heiße.|34
Mein Name ist|Моё имя|майн на́мэ ист|Mein Name ist Lena.|Моё имя — Лена.|___ Anna Weber.|Моё имя — Анна Вебер.|В mein звук «ай». Name пишется с большой буквы.|34
Ich komme aus|Я родом из|ихь ко́мэ аус|Ich komme aus Österreich.|Я родом из Австрии.|___ der Schweiz.|Я родом из Швейцарии.|Aus указывает на происхождение.|45
Ich wohne in|Я живу в|ихь во́нэ ин|Ich wohne in Berlin.|Я живу в Берлине.|___ einem Haus.|Я живу в доме.|Буква w звучит как «в». В wohne буква h удлиняет «о».|23
Ich spreche|Я говорю|ихь шпрэ́хьэ|Ich spreche Deutsch.|Я говорю по-немецки.|___ ein bisschen Englisch.|Я немного говорю по-английски.|Sp в начале корня звучит как «шп».|12
`,
  Семья: `
die Mutter|мама|ди му́та|Das ist die Mutter von Finn.|Это мама Финна.|Hier ist ___ von Anna.|Вот мама Анны.|Учи слово вместе с артиклем die.|25
der Vater|папа|дэр фа́та|Das ist der Vater von Lena.|Это папа Лены.|Wo ist ___ von Klara?|Где папа Клары?|Здесь V читается как «ф».|15
die Schwester|сестра|ди швэ́ста|Hier ist die Schwester von Anna.|Вот сестра Анны.|Klara ist ___ von Anna.|Клара — сестра Анны.|Sch звучит как «ш», а w как «в».|45
der Bruder|брат|дэр бру́да|Das ist der Bruder von Michael.|Это брат Михаэля.|Michael ist ___ von Klara.|Михаэль — брат Клары.|Безударное окончание er похоже на короткое «а».|35
die Eltern|родители|ди э́льтэрн|Hier sind die Eltern von Anna.|Вот родители Анны.|Mama und Papa sind ___.|Мама и папа — родители.|Eltern употребляется во множественном числе.|12
`,
  'Числа 1–5': `
eins|один|айнс|Eins, zwei, drei!|Один, два, три!|0, ___, 2|0, один, 2|При счёте говори eins. Перед Haus будет ein Haus.|23
zwei|два|цвай|Ich habe zwei Brüder.|У меня два брата.|1, ___, 3|1, два, 3|Z звучит как «ц», ei как «ай».|34
drei|три|драй|Wir sind drei.|Нас трое.|2, ___, 4|2, три, 4|Сравни окончания zwei и drei.|24
vier|четыре|фир|Wir haben vier Tassen.|У нас четыре чашки.|3, ___, 5|3, четыре, 5|V звучит как «ф», ie — долгое «и».|35
fünf|пять|фюнф|Das sind fünf Euro.|Это пять евро.|4, ___, 6|4, пять, 6|Вместо ü можно набрать ue.|14
`,
}
