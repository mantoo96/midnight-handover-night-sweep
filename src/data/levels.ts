import lobbyBefore from '/assets/lobby-advanced-before.svg?raw';
import lobbyAfter from '/assets/lobby-advanced-after.svg?raw';
import kitchenBefore from '/assets/kitchen-2355.svg?raw';
import kitchenAfter from '/assets/kitchen-0005.svg?raw';
import cemeteryBefore from '/assets/cemetery-2355.svg?raw';
import cemeteryAfter from '/assets/cemetery-0005.svg?raw';

const photo = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export type BoardSide = 'before' | 'after';
export type Language = 'zh' | 'en';

export type Hotspot = {
  id: string;
  x: number;
  y: number;
  radius: number;
  clue: string;
  clueEn: string;
  hint: string;
  hintEn: string;
  detail: string;
  detailEn: string;
};

export type Level = {
  id: string;
  code: string;
  title: string;
  titleEn: string;
  location: string;
  locationEn: string;
  hook: string;
  hookEn: string;
  closing: string;
  closingEn: string;
  beforeLabel: string;
  beforeLabelEn: string;
  afterLabel: string;
  afterLabelEn: string;
  difficulty: string;
  difficultyEn: string;
  timeLimit: number;
  images: {
    before: string;
    after: string;
  };
  hotspots: Hotspot[];
};

export const levels = [
  {
    id: 'lobby-00-05',
    code: 'CASE 00:05',
    title: '旅店前台 · 夜班交接',
    titleEn: 'Hotel Lobby · Night Handover',
    location: '前台',
    locationEn: 'Lobby',
    hook: '夜灯没有熄灭，墙上的时钟也走到了不该到的地方。对照两张照片，找出午夜访客留下的三条证据。',
    hookEn: 'The night light stayed on, and the wall clock moved where it should not. Compare both photos and trace three clues left by the midnight visitor.',
    closing: '短针走过了几个钟点，画像旁多了一把钥匙。柜台前的湿脚印还没干。下一班，去厨房。',
    closingEn: 'The hour hand skipped hours. A key hangs by the portrait, and the prints at the desk are still wet. Next stop: the kitchen.',
    beforeLabel: '23:55  ·  交班前',
    beforeLabelEn: '23:55  ·  BEFORE HANDOVER',
    afterLabel: '00:05  ·  交班后',
    afterLabelEn: '00:05  ·  AFTER HANDOVER',
    difficulty: '进阶巡查',
    difficultyEn: 'ADVANCED SWEEP',
    timeLimit: 45,
    images: {
      before: photo(lobbyBefore),
      after: photo(lobbyAfter),
    },
    hotspots: [
      {
        id: 'lobby-clock',
        x: 77,
        y: 58,
        radius: 30,
        clue: '墙上的时钟被拨快了',
        clueEn: 'The wall clock was set forward',
        hint: '先别看分针。只过了十分钟，短针该朝哪边？',
        hintEn: 'Ignore the minute hand. How far could the hour hand move in ten minutes?',
        detail: '两张照片只差十分钟，短针却从左上方转到了右下方。',
        detailEn: 'Only ten minutes passed, but the short hand moved from the upper left to the lower right.',
      },
      {
        id: 'lobby-key',
        x: 407,
        y: 109,
        radius: 40,
        clue: '房门钥匙被挂到画像旁',
        clueEn: 'A room key appeared beside the portrait',
        hint: '猫的姿势没变，看看它爪子旁边。',
        hintEn: 'The cat has not moved. Look beside its paw.',
        detail: '一把黄铜钥匙穿过了画像里的猫爪。',
        detailEn: 'A brass key now hangs across the cat portrait.',
      },
      {
        id: 'lobby-footprints',
        x: 241,
        y: 276,
        radius: 45,
        clue: '地板多出两枚湿脚印',
        clueEn: 'Two wet footprints appeared',
        hint: '把视线从柜台移到地毯上。',
        hintEn: 'Follow the edge of the desk down to the rug.',
        detail: '脚印朝着前台方向，还没有干。',
        detailEn: 'The prints point toward the desk and are still wet.',
      },
    ],
  },
  {
    id: 'kitchen-00-05',
    code: 'CASE 01:05',
    title: '女巫厨房 · 配方失踪',
    titleEn: "Witch's Kitchen · Missing Recipe",
    location: '厨房',
    locationEn: 'Kitchen',
    hook: '厨房的锅还在沸腾，配方卷轴却被人改过。仔细看火候、配方和墙上的时间。',
    hookEn: 'The cauldron is still boiling, but someone altered the recipe scroll. Check the heat, the recipe, and the time on the wall.',
    closing: '铜钟也被人拨过。配方上留下红记号，锅口的蒸汽里竟睁开了眼睛。去墓园看看门锁。',
    closingEn: 'Another clock was reset. A red mark stains the recipe and the steam is watching. Check the cemetery gate.',
    beforeLabel: '23:55  ·  熄灯前',
    beforeLabelEn: '23:55  ·  BEFORE LIGHTS OUT',
    afterLabel: '00:05  ·  锅炉房',
    afterLabelEn: '00:05  ·  BOILER ROOM',
    difficulty: '夜视挑战',
    difficultyEn: 'NIGHT VISION',
    timeLimit: 50,
    images: {
      before: photo(kitchenBefore),
      after: photo(kitchenAfter),
    },
    hotspots: [
      {
        id: 'kitchen-clock',
        x: 390,
        y: 67,
        radius: 31,
        clue: '铜钟的指针被拨动了',
        clueEn: 'The copper clock was reset',
        hint: '把两张照片里铜钟的短针对在一起看。',
        hintEn: 'Compare the short hands on the copper clocks.',
        detail: '照片只隔了十分钟，铜钟的短针却跨过了好几个钟点。',
        detailEn: 'The photos are ten minutes apart, but the hour hand has moved several hours.',
      },
      {
        id: 'kitchen-recipe',
        x: 100,
        y: 181,
        radius: 28,
        clue: '配方卷轴多了一个红色标记',
        clueEn: 'A red warning appeared on the recipe',
        hint: '卷轴上的字还在，留意签在字旁的颜色。',
        hintEn: 'The writing is still there. Check the color of the mark beside it.',
        detail: '原本的绿色勾选，被换成了警告符号。',
        detailEn: 'A green check was replaced by a warning mark.',
      },
      {
        id: 'kitchen-cauldron',
        x: 257,
        y: 170,
        radius: 43,
        clue: '锅里的蒸汽睁开了眼睛',
        clueEn: 'The steam in the cauldron grew eyes',
        hint: '别数架子上的瓶子，看一眼锅口上方。',
        hintEn: 'Leave the bottles on the shelf and look just above the pot.',
        detail: '沸腾的药汤里出现了不属于厨房的眼睛。',
        detailEn: 'A pair of eyes appeared in the boiling potion.',
      },
    ],
  },
  {
    id: 'cemetery-00-05',
    code: 'CASE 02:05',
    title: '墓园大门 · 午夜来客',
    titleEn: 'Cemetery Gate · Midnight Visitor',
    location: '墓园',
    locationEn: 'Cemetery',
    hook: '大门明明上了锁，墓碑上的乌鸦却换了一双眼睛。找出夜色里被改写的三处细节。',
    hookEn: 'The gate was locked, yet the raven on the tombstone has a new pair of eyes. Find three details rewritten in the dark.',
    closing: '红雾掠过月亮，乌鸦的眼睛亮了起来。铁锁还在，锁扣却开了。这就是访客留下的最后一站。',
    closingEn: 'Red mist crossed the moon and the raven’s eye lit up. The lock is still there, but its shackle is open. The trail ends here.',
    beforeLabel: '23:55  ·  封园前',
    beforeLabelEn: '23:55  ·  BEFORE CLOSING',
    afterLabel: '00:05  ·  封园后',
    afterLabelEn: '00:05  ·  AFTER CLOSING',
    difficulty: '深夜勘验',
    difficultyEn: 'AFTER-DARK AUDIT',
    timeLimit: 55,
    images: {
      before: photo(cemeteryBefore),
      after: photo(cemeteryAfter),
    },
    hotspots: [
      {
        id: 'cemetery-moon',
        x: 84,
        y: 65,
        radius: 40,
        clue: '月亮后面多了一层红雾',
        clueEn: 'A red haze rose behind the moon',
        hint: '先抬头，比较月亮下沿的夜色。',
        hintEn: 'Look up. Compare the sky along the lower edge of the moon.',
        detail: '云层把月光染成了不自然的暗红色。',
        detailEn: 'A cloud has stained the moonlight an unnatural red.',
      },
      {
        id: 'cemetery-lock',
        x: 253,
        y: 224,
        radius: 30,
        clue: '铁门的锁扣被撬开了',
        clueEn: 'The gate latch was pried open',
        hint: '锁没丢。看看弯曲的金属扣还连不连着。',
        hintEn: 'The lock is still there. Is the curved shackle still closed?',
        detail: '锁还挂在门上，U 形扣却已经弹开。',
        detailEn: 'The padlock is still there, but its U-shaped shackle is open.',
      },
      {
        id: 'cemetery-raven',
        x: 398,
        y: 168,
        radius: 33,
        clue: '乌鸦换上了发光的眼睛',
        clueEn: 'The raven has glowing eyes',
        hint: '数墓碑没有用，看看守在上面的那位。',
        hintEn: 'Do not count the stones. Look at the bird on top.',
        detail: '同一只乌鸦，瞳孔在午夜后变成了红色。',
        detailEn: 'The same raven now has red pupils after midnight.',
      },
    ],
  },
] satisfies Level[];

export const defaultLevel = levels[0];
