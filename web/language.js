'use strict';
function tr(ru,en){return st.lang==='en'?en:ru}
function gameStats(item){
 const stats=tr(item.statsRU,item.statsEN)??item.stats?.map(translateStat)??[];
 return stats.map(line=>st.lang==='ru'?line.replace(/(\d)\.(?=\d)/g,'$1,'):line);
}
function description(item){return (tr(item.onlyStatsRU,item.onlyStatsEN)??item.onlyStats)?gameStats(item).join('\n'):tr(item.text,item.en)||''}
function itemTooltip(item){
 const stats=gameStats(item),lore=tr(item.loreRU,item.loreEN);
 const lines=stats.map(line=>'<div>'+e(line)+'</div>').join('');
 const effect=(tr(item.onlyStatsRU,item.onlyStatsEN)??item.onlyStats)?'':description(item);
 return (lines?'<div class="gameStats'+((tr(item.onlyStatsRU,item.onlyStatsEN)??item.onlyStats)?' desc':'')+'">'+lines+'</div>':'')+
  (effect?'<p class="desc">'+e(effect)+'</p>':'')+
  (lore?'<p class="gameLore">'+e(lore)+'</p>':'');
}
function glossary(s){return Object.fromEntries(s.trim().split('\n').map(line=>line.split('|')))}
const terms=glossary(`
БАЛАГАН|BALAGAN
у победителей|of winners
Жду матч ивента|Waiting for event
Помощник|Assistant
Реликвии|Relics
Мини-окно|Build overlay
Скрыть сборку|Hide build
Настройки|Settings
Русский|Russian
Герой определён|Hero detected
Автовыбор героя|Auto-detect hero
Герой закреплён|Hero locked
Переключить распознавание героя|Toggle hero detection
Балаган безумия|Midway Madness
ТЁМНЫЙ КАРНАВАЛ|DARK CARNIVAL
СБОРКА|BUILD
забегов · Безумие|runs · Madness
забегов|runs
Стартовая рекомендация|Starter suggestion
Своя сборка|Custom build
Как считается оценка|How grades work
Приоритет для|Priority for
Что взять|What to pick
Сувениры|Souvenirs
Лавка|Shop
С экрана|On screen
Ваши варианты|Your picks
Сбросить|Reset
Все варианты отмечены.|All options collected.
Сборка предметов|Item build
Мини-окно сборки|Build overlay
Первые покупки|Opening items
Обувь|Boots
К финалу|Late game
Все предметы|All items
Вижу на экране|On screen
Цель|Target
Примочки|Augments
Подробнее|Details
Уже взято|Collected
Новый забег|New run
Добавить в инвентарь|Add to inventory
Отмечайте взятые предметы и сувениры|Mark items and souvenirs as collected
Как считаются рекомендации|How recommendations work
ДОСТИЖЕНИЕ|ACHIEVEMENT
Создайте 22 разные реликвии|Craft 22 different relics
Приоритет включён|Prioritized
Дать приоритет|Prioritize
Поиск по названию или компоненту|Search by name or component
Только недостающие|Missing only
Сменить героя|Change hero
Показано|Showing
из 26 · отметки сохраняются между забегами|of 26 · Progress carries over between runs
Доступно|Available
Другие герои|Other heroes
Снять отметку|Unmark relic
Отметить для достижения|Mark for achievement
Нет совпадений. Измените фильтры.|No matches. Try other filters.
Экран с Dota 2|Dota 2 display
Для сканирования и мини-окон. Играйте в окне без рамки.|Use borderless window mode for scanning and overlays.
Авто · экран игры|Auto · Game display
Мини-окна пропускают клики в игру.|Clicks pass through overlays to the game.
Справа сверху|Top right
Слева сверху|Top left
Справа снизу|Bottom right
Слева снизу|Bottom left
Размер подсказок|Overlay size
Масштаб панелей поверх игры|Scale the in-game panels
Автосканирование|Auto scan
В активном окне Dota 2 видно тир над каждой карточкой. Лавка и шесть слотов инвентаря проверяются вместе. При переключении из игры сканирование останавливается.|Grades appear above the cards. The shop and six inventory slots are checked together. Scanning pauses when you leave Dota 2.
Распознавать героя|Detect hero
По значкам способностей внизу экрана. Ручной выбор закрепит героя. Если значки не видны, проверьте имя на панели сборки.|Uses the ability icons at the bottom. Manual selection locks the hero. If the icons are hidden, check the name in the build overlay.
Включено|On
Выключено|Off
Сочетание клавиш|Shortcut modifier
Смените модификатор, если сочетания заняты в игре.|Switch modifiers if the game already uses these shortcuts.
Горячие клавиши|Hotkeys
Показать или скрыть реликвии|Show or hide relics
Следующая страница рецептов|Next recipe page
Показать или скрыть сборку|Show or hide the build
Скрыть подсказки выбора|Dismiss recommendations
Открыть помощник|Open assistant
Заняты другой программой|Already in use
Версия для браузера|Browser version
Сравнивайте варианты в разделе «Своя сборка». Мини-окно использует режим «картинка в картинке», если его поддерживает браузер. Автосканирование и горячие клавиши есть в приложении для Windows.|Compare options in Custom build. The overlay uses Picture-in-Picture when supported. The Windows app provides automatic scanning and global shortcuts.
Сканирование локальное. Кадры экрана и инвентарь не отправляются на сайт. Помощник не управляет игрой и не читает её память.|Scanning is local. Screenshots and inventory stay on this device. The assistant does not control the game or read its memory.
Данные и оценки|Data and grades
Закрыть|Close
Выберите героя|Choose a hero
Поиск по 31 герою|Search 31 heroes
Сборки|Builds for
среди билдов героя|of hero builds
По доступным способностям и предметам|Based on abilities and available items
Сначала ищите верхние примочки. Сверяйте способность и эффект, значение бонуса зависит от уровня.|Prioritize the top augments. Check the ability and effect, as the bonus depends on the level.
рецепт|recipe
или|or
Вне текущей сборки|Outside this build
Назад|Back
золота|gold
Из чего собрать|Components
Что собрать дальше|Builds into
Доступно героям|Available to heroes
Убрать из взятых|Remove from inventory
Снять цель|Clear target
Собирать|Build next
Учтено для 22|Counted toward 22
В зачёт 22|Count toward 22
Сравните до трёх вариантов|Compare up to three picks
Предметы и сувениры|Items and souvenirs
Название или эффект|Name or effect
Сравнить|Compare
Совпадений нет.|No matches.
Уже выбрано три варианта|Three options already selected
Не распознано|Unknown
Из двух|Best of two
Компонент|Component
Сборка|Build
Приоритет|Priority
Остался рецепт|Recipe needed
Все части есть|All parts ready
Оценки равны|Tied grades
Особое|Special
Инвентарь|Inventory
Старт|Start
Нет кадра|No image
Герой?|Hero?
Авто|Auto
В лавке|Shop pick
Сборка готова|Build complete
Лучшее|Best
Разрешите всплывающее окно в браузере|Allow pop-ups in your browser
Некоторые сочетания клавиш заняты. Проверьте настройки.|Some hotkeys are in use. Check Settings.
Начать новый забег?|Start a new run?
Отметки «Уже взято» и цель сборки сбросятся. Прогресс достижения сохранится.|Your inventory and build target will be reset. Achievement progress will be kept.
Начать заново|Start over
Авто выключено|Auto off
Сканирую игру|Scanning
Жду Dota 2|Waiting for Dota 2
Не вижу окно игры. Проверьте монитор и включите режим без рамки.|Game window unavailable. Check the display and use borderless mode.
Автосканирование включено. Нажмите, чтобы выключить.|Auto scan is on. Click to turn it off.
Включить подсказки поверх Dota 2|Enable Dota 2 overlays
Сувенир героя|Hero souvenir
Основной пул|Main pool
Дополнительный пул|Extra pool
Усиливает|Boosts
Для атак|Attack build
Для заклинаний|Spell build
Для поддержки|Support
Для ближнего боя|Melee
Страховка от гибели|Death protection
Экономика на старте|Early economy
На старте|Early game
брали первым|first pick
к финалу|late game
Реликвия героя|Hero relic
Предмет героя|Hero item
Выживаемость|Survivability
Основная сборка|Core build
Обувь для билда|Recommended boots
Первая покупка|Opening item
в первых лавках|early shops
Для достижения|Achievement
Ваша цель|Your target
Для|For
Окна поверх игры недоступны. Можно сравнивать предметы вручную.|Overlays unavailable. You can still compare picks manually.
`);
const statTerms=glossary(`
Бонус к скорости атаки|Attack speed bonus
Радиус попадания духа|Spirit hit radius
Урон/лечение в секунду|Damage/healing per second
Урон копий|Illusion damage
Урон в секунду от огненного следа|Trail damage per second
Радиус огненного следа|Fire trail radius
Целей|Targets
Доп. скорость атаки (Wex)|Bonus attack speed (Wex)
Урон от горения в секунду (Exort)|Burn damage per second (Exort)
Уменьшение перезарядок|Cooldown reduction
Восстановление маны|Mana restoration
Расстояние|Distance
Лечение от Illuminate|Illuminate healing
Шанс критической атаки|Critical strike chance
Число отскоков|Bounces
Длит. невидимости|Invisibility duration
Усиление отсроченного лечения|Delayed healing amplification
Мин. длительность обездвиживания|Minimum root duration
Скорость передвижения|Movement speed
Дальность применения|Cast range
Радиус взрыва|Blast radius
Радиус приклеивания|Latch radius
Длительность заряда|Charge duration
Атак|Attacks
Ловкость|Agility
Сила|Strength
Интеллект|Intelligence
Универсальный|Universal
Универсал|Universal
Базовое здоровье барьера|Base barrier health
Базовый урон|Base damage
Вампиризм|Lifesteal
Восстановление здоровья союзников|Ally health regeneration
Время восстановления заряда|Charge restore time
Время сброса|Reset time
Дальность|Range
Дальность прорубания|Cleave distance
Дальность прыжка|Jump distance
Длительность|Duration
Длительность оглушения|Stun duration
Длительность притягивания|Pull duration
Длительность эффекта|Effect duration
Доля урона от атаки|Attack damage percentage
Доп. базовый урон|Bonus base damage
Доп. броня|Bonus armor
Доп. восстановление здоровья|Bonus health regen
Доп. восстановление маны|Bonus mana regen
Доп. дальность атаки при активации|Active attack range
Доп. скорость|Bonus speed
Доп. скорость атаки|Bonus attack speed
Доп. скорость передвижения|Bonus movement speed
Доп. скорость разбега|Bonus charge speed
Доп. урон атак от базового|Bonus base attack damage
Доп. урон за убитого крипа|Damage per creep kill
Доп. урон по героям|Bonus hero damage
Дополнительный урон|Bonus damage
Здоровье общего барьера|Universal barrier health
Критический урон|Critical damage
Лечение в секунду|Heal per second
Лечение от атаки по герою|Heal per hero hit
Макс. дополнительный урон|Max bonus damage
Макс. скорость атаки|Max attack speed
Макс. урон|Max damage
Макс. урон ужаса|Max horror damage
Макс. целей|Max targets
Макс. число эффектов|Max stacks
Макс. эффектов|Max stacks
Максимум эффектов|Max stacks
Моментальный урон|Instant damage
Начальное лечение|Initial heal
Начальный урон|Initial damage
Отскоков|Bounces
Перезарядка|Cooldown
Радиус|Radius
Радиус пульсации|Pulse radius
Радиус удара|Impact radius
Ракет в секунду|Rockets per second
Скорость атаки за эффект|Attack speed per stack
Снижение урона|Damage reduction
Снижение урона спереди|Front damage reduction
Суммарный урон|Total damage
Увеличение урона|Damage increase
Уровень способности|Ability level
Урон|Damage
Урон в секунду|Damage per second
Урон за атаку|Damage per attack
Урон за крипа|Damage per creep
Урон за притоп|Damage per stomp
Урон за пульсацию|Damage per pulse
Урон за срабатывание|Damage per proc
Урон за эффект|Damage per stack
Урон копья|Spear damage
Урон от атаки|Attack damage
Урон от взрыва|Explosion damage
Урон от метки пустоты|Void mark damage
Урон от попадания|Hit damage
Урон от приземления|Landing damage
Урон от скорости передвижения|Damage from movement speed
Урон от травмы|Trauma damage
Урон от удара|Impact damage
Урон повторных атак|Repeat attack damage
Урон тотема|Totem damage
Усиление лечения за 10% отсутствующего здоровья|Heal amp per 10% missing HP
Число атак|Attacks
Число доп. целей|Extra targets
Число залпов|Salvos
Число ударов|Hits
Шанс|Chance
Шанс оглушающего удара|Bash chance
Шанс оцепенения|Root chance
Ширина|Width
Ширина стрелы|Arrow width
Штраф к скорости при активации|Active speed penalty
Debuff_immune_bonus_damage_pct|Bonus damage vs debuff immunity
к броне|armor
к вампиризму|lifesteal
к вампиризму заклинаниями|spell lifesteal
к восстановлению здоровья|health regen
к восстановлению маны|mana regen
к выбранному атрибуту|selected attribute
к дальности атаки (в ближнем бою)|melee attack range
к дальности атаки (в дальнем бою)|ranged attack range
к дальности заклинаний|cast range
к длительности отрицательных эффектов|debuff duration
к здоровью|health
к интеллекту|intelligence
к ловкости|agility
к мане|mana
к пополнению здоровья|health restoration
к радиусу заклинаний|spell radius
к силе|strength
к скорости атаки|attack speed
к скорости передвижения|movement speed
к скорости применения заклинаний|cast speed
к сопротивлению замедлениям|slow resistance
к сопротивлению магии|magic resistance
к сопротивлению эффектам|status resistance
к уклонению|evasion
к уменьшению перезарядок заклинаний|cooldown reduction
к уменьшению расхода и потери маны|mana cost and loss reduction
к уменьшению расхода маны|mana cost reduction
к урону|damage
к урону (ближний бой)|melee damage
к урону (дальний бой)|ranged damage
к урону от заклинаний|spell damage
к усилению восстановления маны|mana regen amplification
ко всем атрибутам|all attributes
доп. дальность атаки (в дальнем бою): 150|150 bonus ranged attack range
доп. дальность заклинаний от ауры: 150|150 bonus cast range aura
`);
function translateStat(s){
 if(st.lang!=='en')return s;
 const key=s.replace(/^[+−0-9.% /,-]+/,'');
 return Object.hasOwn(statTerms,key)?s.slice(0,s.length-key.length)+statTerms[key]:s;
}
const phrases=Object.keys(terms).sort((a,b)=>b.length-a.length);
function translateText(text){
 if(st.lang!=='en'||!/[А-Яа-яЁё]/.test(text))return text;
 let result=text.replace(/Есть (\d+) из (\d+)/g,'Have $1 of $2');
 for(const k of phrases){
  if(result.includes(k))result=result.replaceAll(k,terms[k]);
  if(!/[А-Яа-яЁё]/.test(result))break;
 }
 return result;
}
function localize(root){
 if(!root||st.lang!=='en')return;
 const iter=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 for(let t=iter.nextNode();t;t=iter.nextNode()){
  const translation=translateText(t.nodeValue);
  if(t.nodeValue!==translation)t.nodeValue=translation;
 }
 for(const el of root.querySelectorAll('[placeholder],[title],[aria-label]')){
  for(const k of ['placeholder','title','aria-label'])if(el.hasAttribute(k))el.setAttribute(k,translateText(el.getAttribute(k)));
 }
}
