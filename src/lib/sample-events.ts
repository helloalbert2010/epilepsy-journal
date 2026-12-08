import type { EventKind, EventRecord } from "@/lib/events";

type Details = Partial<Pick<EventRecord, "before" | "after" | "medication" | "injury" | "witness" | "uncertainty" | "durationText">> & {
  kind?: EventKind;
  recovery: string;
};

// This timeline and every statement in it are fictional.
function event(
  occurredAt: string,
  title: string,
  durationSeconds: number | null,
  during: string,
  details: Details,
): EventRecord {
  const {
    kind = "seizure", before = null, after = null, recovery, medication = null,
    injury = null, witness = null, uncertainty = [], durationText = durationSeconds === null
      ? null : "约 " + durationSeconds + " 秒",
  } = details;

  const summary = [during, durationText && "持续" + durationText + "。", recovery].filter(Boolean).join("");
  const rawText = [before, during, durationText && "持续" + durationText + "。", after, recovery, medication, injury]
    .filter(Boolean).join("");

  return {
    id: "demo-" + occurredAt.replace(/\D/g, ""),
    isSample: true,
    createdAt: new Date(occurredAt + ":00+08:00").toISOString(),
    occurredAt, title, kind, summary, rawText, durationSeconds, durationText,
    before, during, after, recovery, medication, injury, witness, uncertainty,
  };
}

export const SAMPLE_EVENTS: EventRecord[] = [
  event("2025-12-09T21:15", "晚饭后说话中断", 45, "说到一半突然停住，叫名没有回应，左手反复摩擦衣袖。", {
    before: "前一晚赶项目，只睡了约 5 小时。", after: "回过神时忘了刚才说到哪里。",
    recovery: "约 8 分钟后能照常聊天。", medication: "自报当天按计划服药。", witness: "伴侣目击，凭印象估时。",
  }),
  event("2025-12-18T07:42", "早餐时凝视和搓指", 38, "拿着勺子停住，目光直视前方，右手拇指与食指反复摩擦。", {
    before: "昨夜睡约 7 小时。", after: "片刻后问伴侣怎么了。", recovery: "约 6 分钟后恢复平常。",
    medication: "昨晚按计划服药。", witness: "伴侣目击并用手机计时。",
  }),
  event("2025-12-30T16:08", "独处时短暂的上腹异样感", 15, "自觉上腹有一股往上涌的感觉，仍能操作手机，未发现记忆缺失。", {
    kind: "suspected_seizure", recovery: "感觉自行消退，此后能继续工作。",
    witness: "本人记录，独处。", uncertainty: ["本人怀疑与以往发作有关，无人观察期间反应。"],
  }),
  event("2026-01-05T08:18", "出门前短暂无反应", 50, "在门边停止系鞋带，呼唤时无回应，片刻后又继续动作。", {
    before: "前一晚睡约 4.5 小时。", after: "不记得伴侣叫过自己。", recovery: "约 10 分钟后出门。",
    medication: "自报昨晚漏服一次，早晨按原计划服药。", witness: "伴侣目击，时长估计。",
  }),
  event("2026-01-13T19:36", "客厅里短暂凝视", 55, "坐着凝视，手指反复捻动，伴侣问话时无应答。", {
    before: "刚吃完晚饭，自述先有上腹上涌感。", after: "起初没接上对话，感觉疲倦。",
    recovery: "约 12 分钟后能正常对话。", medication: "自报近期未漏服。", witness: "伴侣目击并估时。",
  }),
  event("2026-01-22T12:41", "办公时停下打字", 35, "双手停在键盘上，座位旁同事叫了两声才回头。", {
    before: "午休前工作，前夜睡约 5 小时。", after: "本人记得开始打字，记不清短暂停顿。",
    recovery: "休息约 5 分钟后继续工作。", witness: "同事目击并估时。",
  }),
  event("2026-01-28T10:12", "上午明显困倦", null, "上午持续打瞌睡，叫名能立即回答，全程记得当时情况。", {
    kind: "discomfort", durationText: "约 1 至 2 小时", before: "那天起得比平时早，早餐后出现困意。",
    recovery: "中午短睡后缓解。", medication: "早晨按处方服药。本人想在复诊时核对困倦何时开始。",
    witness: "本人记录。",
  }),
  event("2026-02-03T06:52", "清晨刷牙时突然停住", 40, "手停在半空，眼睛睁着，叫名没反应。站着扶住台面，没有摔倒。", {
    before: "出差回家较晚，睡约 5 小时。", recovery: "约 7 分钟后能准确复述当天安排。",
    medication: "前一晚比平时晚服约 2 小时。", injury: "未见受伤。", witness: "伴侣目击并估时。",
  }),
  event("2026-02-12T20:18", "餐桌旁发呆后回过神", 60, "拿筷子的手停住，嘴有轻微咂动，约 1 分钟内未回应。", {
    before: "自述当日作息如常。", after: "短时答非所问，之后说有些累。", recovery: "约 15 分钟后能继续交谈。",
    medication: "自报当天无漏服或晚服。", witness: "伴侣目击并用手机计时。",
  }),
  event("2026-02-17T14:20", "会议结束后发现短时记忆空白", null, "回过神发现会议已结束，几句话记不清。同事当时没留意。", {
    kind: "suspected_seizure", before: "上午连续开会，午饭后坐着犯困。",
    recovery: "发现后能正常工作。", witness: "本人回忆，过程无目击资料。",
    uncertainty: ["开始、持续时间和期间反应均不清楚。"],
  }),
  event("2026-02-26T18:07", "下班后在沙发上短暂愣住", 42, "手掌摊放在膝上，叫名字没应，右手来回抚摸裤缝。", {
    before: "自觉听到声音有点远，随后只记得伴侣在旁。", recovery: "约 9 分钟后能起身找水喝。",
    medication: "本人记录当天按计划服药。", witness: "伴侣目击并估时。",
  }),
  event("2026-03-05T20:46", "洗碗途中突然不应答", 43, "放下碗后盯着水槽，手指重复捻动，伴侣呼唤时没回应。", {
    before: "晚餐后无特殊不适。", after: "刚恢复时说话比平时慢。",
    recovery: "约 10 分钟后恢复。", injury: "未受伤。", witness: "伴侣目击并估时。",
  }),
  event("2026-03-16T07:26", "穿外套时停顿", 32, "拉拉链时停住不动，有短时间没理会伴侣问话。", {
    before: "前一晚睡约 6 小时。", after: "不记得停下时发生了什么。",
    recovery: "约 5 分钟后能照常准备上班。", medication: "自报近一周按计划服药。",
    witness: "伴侣目击并估时。",
  }),
  event("2026-03-25T17:03", "久坐后起身眼前发黑", 12, "站起来时眼前一黑，扶了扶桌边。能和同事说话，未失去意识。", {
    kind: "discomfort", before: "下午久坐，喝水少。", recovery: "坐下后约 1 分钟缓解。",
    injury: "未摔倒。", witness: "同事看到本人扶住桌边，本人估时。",
  }),
  event("2026-04-08T21:32", "收拾桌面时反复捻纸巾", 48, "拿纸巾后停住，反复捻纸巾边角，呼唤时无回应。", {
    before: "此前自觉上腹不适一瞬。", after: "安静坐了一会儿，能回答简单问题。",
    recovery: "约 11 分钟后恢复日常谈话。", medication: "当天按计划服药。", witness: "伴侣目击并估时。",
  }),
  event("2026-04-26T09:54", "周末读报时短暂停顿", 29, "伴侣递水时发现本人没应答，手里一直握着报纸，过一会儿抬头。", {
    before: "前夜睡约 8 小时。", recovery: "约 4 分钟后能继续看报。",
    medication: "早晨已按计划服药。", witness: "伴侣看到过程，凭印象估时。",
  }),
  event("2026-05-19T18:29", "散步中停步凝视", 31, "走到小区长椅旁停住，叫名未回应，手反复摩擦外套边。", {
    before: "出门前无明显不适。", after: "有点疲倦，能说出现在在哪里。",
    recovery: "坐下约 6 分钟能继续散步。", medication: "自报近期按计划服药。", witness: "伴侣目击并估时。",
  }),
  event("2026-06-12T15:41", "短暂上腹感伴恍惚", 10, "上腹突然发紧，短暂恍惚，仍能看清同事发来的消息并回复。", {
    kind: "suspected_seizure", recovery: "自觉约半分钟后完全恢复。",
    witness: "本人记录。", uncertainty: ["本人不能确定是否与以往发作有关。"],
  }),
  event("2026-07-24T20:54", "沙发上半分钟不应答", 34, "看节目时目光停住，右手指轻微揉搓，叫名没反应。", {
    before: "较前一晚睡眠少，约 6 小时。", after: "过几分钟才想起电视里在放什么。",
    recovery: "约 7 分钟后恢复。", medication: "自报当天按计划服药。", witness: "伴侣目击并估时。",
  }),
  event("2026-08-15T16:19", "炎热天气外出后头痛", null, "太阳下行走后额头胀痛，自始至终能正常说话，没有记忆空白。", {
    kind: "discomfort", durationText: "约 30 至 45 分钟", before: "户外步行约 20 分钟，天气闷热。",
    recovery: "进室内休息并喝水后渐缓。", witness: "本人记录。",
  }),
  event("2026-09-05T07:39", "餐桌前叫名无应答", 44, "端杯子的动作停住，手没松开杯子，呼唤时无回应。", {
    before: "前一晚加班，睡约 5 小时。", after: "说自己像刚走神了一下。",
    recovery: "约 9 分钟后恢复平时状态。", medication: "自报昨晚漏服一次。", witness: "伴侣目击并估时。",
  }),
  event("2026-09-29T21:13", "看书时反复搓手", 37, "坐着突然不回应，反复搓双手，随后主动问伴侣在说什么。", {
    before: "自报当日前夜睡约 7.5 小时。", after: "能认出伴侣，短时间想不起刚读过的内容。",
    recovery: "约 7 分钟后恢复。", medication: "自报当天按计划服药。", witness: "伴侣目击并估时。",
  }),
  event("2026-10-09T18:46", "下班后说话中断", 52, "在楼道讲话时突然停下，叫名几次均未回应，右手摩擦衣袖。", {
    before: "前一晚在外地，早起赶车，睡不到 5 小时。", after: "数分钟后能说清发生前在做什么。",
    recovery: "约 13 分钟后恢复正常。", medication: "前一晚比平时晚服约 1 小时。", witness: "同事目击并估时。",
  }),
  event("2026-10-20T09:23", "独自通勤时短暂恍神", null, "下车后发现不记得刚才一两站。没有人提醒，也未发现摔倒或物品掉落。", {
    kind: "suspected_seizure", before: "车上坐着，有睡意。", recovery: "到站后能照常上班。",
    witness: "本人记录。", uncertainty: ["似有记忆空白，时长不清，无法确定期间是否睡着。"],
  }),
  event("2026-10-30T20:07", "厨房里突然停步并擦伤", 76, "走到料理台前突然停步叫不应，右手反复抓衣摆，身体失去平衡蹭到桌角。", {
    before: "自报此前有上腹上涌感。", after: "有疲倦感和短暂的答话困难。",
    recovery: "约 20 分钟后能正常对话。", medication: "自报当天按计划服药。",
    injury: "右前臂擦伤，清洁后贴了创可贴。", witness: "伴侣目击并用手机计时。",
  }),
  event("2026-11-07T10:37", "商店排队时不应答", 39, "排队时突然停下对话，目光发直，右手一直摩擦外套袖口。", {
    before: "前一晚睡约 5.5 小时。", after: "醒过神问是不是已经排到自己。",
    recovery: "约 8 分钟后恢复。", medication: "自报当天按计划服药。", witness: "伴侣目击并估时。",
  }),
  event("2026-11-14T21:04", "客厅短暂凝视伴手指动作", 46, "叫名没应，低头看手，手指重复捻动，未倒地。", {
    before: "前夜睡足 8 小时，白天作息如常。", after: "事后记不住伴侣当时的问题。",
    recovery: "约 10 分钟后能正常交谈。", medication: "用药打卡显示近期均按计划。", witness: "伴侣目击并估时。",
  }),
  event("2026-11-18T09:12", "连续两天早餐后困倦", null, "今早比平时困，午前注意力下降。问话能回应，无记忆空白。", {
    kind: "discomfort", durationText: "约 2 小时", before: "昨夜睡近 8 小时，前一天也在早餐后感到困倦。",
    recovery: "中午前逐渐缓解。", medication: "自报按既有处方用药，想请医生复诊时核对困倦记录。",
    witness: "本人记录。",
  }),
  event("2026-11-27T07:44", "洗漱后突然答不上话", 54, "站在洗手池旁停住，开始叫不应，后来问话时只能点头。", {
    before: "前夜睡约 5 小时。", after: "发作时段的记忆不完整。",
    recovery: "约 14 分钟后能像平时一样回答。", medication: "自报昨晚忘服一次。",
    witness: "伴侣目击并估时。",
  }),
  event("2026-12-01T17:03", "超市里短暂反胃和陌生感", 18, "本人感到周围突然陌生并有反胃感，仍能回答伴侣问话，未观察到异常动作。", {
    kind: "suspected_seizure", recovery: "短暂坐下后如常购物。",
    witness: "本人报告感觉，伴侣观察应答。", uncertainty: ["日记标为疑似，留待复诊核对。"],
  }),
  event("2026-12-02T19:31", "晚饭后再现停顿和搓指", 58, "说话骤停，右手反复搓拇指，叫名无反应。", {
    before: "连续两天晚睡，前夜约睡 4.5 小时。", after: "回神后有些困，记不住刚才的问话。",
    recovery: "约 14 分钟后能照常聊天。", medication: "自报前一晚晚服约 2 小时。",
    witness: "伴侣目击并估时。",
  }),
  event("2026-12-04T07:18", "早餐时动作中断", 36, "拿面包的手停住，目光直视前方，叫名不回应，始终坐在椅子上。", {
    before: "前夜睡 7.5 小时。", after: "数分钟内疲倦但能辨认地点。",
    recovery: "约 8 分钟后继续吃早餐。", medication: "自报当天及前一晚均按计划服药。",
    witness: "伴侣目击并用手机计时。",
  }),
  event("2026-12-06T20:53", "在家发作并出现膝部擦伤", 95, "先停止回答并捻动手指，随后双腿发软，坐倒时右膝蹭到矮柜。", {
    before: "本人记得此前有上腹上涌感，午后打过盹。", after: "起初很困，过几分钟才说清发生前的事。",
    recovery: "约 25 分钟逐渐恢复平时交流。", medication: "自报当天按计划服药，日记未记载额外用药。",
    injury: "右膝皮肤擦伤。", witness: "伴侣目击，时长为手机计时的估计值。",
  }),
  event("2026-12-08T07:12", "出门前出现短暂不应答", 46, "穿外套时停住，叫名无回应，右手反复摩擦袖口，随后自己松开。", {
    before: "前夜因赶工睡约 5 小时。", after: "感到疲倦，说不记得刚才被叫过。",
    recovery: "约 9 分钟后恢复日常对话。", medication: "自报过去一周其余剂次按计划服用。",
    injury: "未见受伤。", witness: "伴侣目击并估时。",
  }),
].reverse();
