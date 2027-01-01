import type { Area, Gear } from './clips';
import type { Muscle } from './draw';

export type Lang = 'sk' | 'en';
/** Názov, tri kroky (štart, pohyb, návrat) a dve chyby. Prvá chyba je tá, ktorú ukazuje animácia, ak ju cvik má. */
export interface Words { name: string; steps: [string, string, string]; wrong: [string, string]; }
const w = (name: string, a: string, b: string, c: string, x: string, y: string): Words => ({ name, steps: [a, b, c], wrong: [x, y] });

export const WORDS: Record<string, Record<Lang, Words>> = {
  'squat': {
    sk: w('Drep', 'Postav sa na šírku ramien, špičky mierne von.', 'Sadaj si dozadu a dole, kolená idú smerom k špičkám a chrbát ostáva rovný.', 'Zatlač do celého chodidla a postav sa.', 'Päty sa dvíhajú a chrbát sa hrbí.', 'Kolená padajú dovnútra.'),
    en: w('Bodyweight squat', 'Stand shoulder-width apart, toes turned out a little.', 'Sit back and down. Knees follow your toes, back stays flat.', 'Push through your whole foot and stand up.', 'Heels lift and the back rounds.', 'Knees cave in.')
  },
  'squat-bar': {
    sk: w('Drep s činkou', 'Činka leží na svaloch pod krkom, nie na krku. Spevni brucho.', 'Klesaj pomaly, činka ostáva nad stredom chodidla.', 'Zatlač do zeme, boky a hrudník idú hore naraz.', 'Chrbát sa ohne a činka ťa ťahá dopredu.', 'Cvičíš bez zarážok a bez niekoho, kto ťa istí.'),
    en: w('Barbell back squat', 'Rest the bar on your upper back muscles, not on your neck. Brace your core.', 'Go down slowly and keep the bar over the middle of your foot.', 'Push the floor away. Hips and chest rise together.', 'The back bends and the bar pulls you forward.', 'Lifting without safety bars or a spotter.')
  },
  'squat-box': {
    sk: w('Podrep k stoličke', 'Postav sa pred stoličku, ktorá sa nešmýka.', 'Zadok posúvaj dozadu, kým sa stoličky zľahka nedotkneš.', 'Nesadaj si naplno, hneď sa postav.', 'Na stoličku spadneš bez brzdenia.', 'Pomáhaš si švihom trupu.'),
    en: w('Chair squat', 'Stand in front of a chair that cannot slide.', 'Push your hips back until you lightly touch the seat.', 'Do not rest on it. Stand straight back up.', 'Dropping onto the chair without control.', 'Swinging your upper body to get up.')
  },
  'lunge': {
    sk: w('Výpad', 'Stoj rovno, nohy na šírku bokov.', 'Sprav dlhý krok a klesaj, kým nemáš obe kolená asi v pravom uhle.', 'Odtlač sa prednou nohou späť a vystriedaj nohy.', 'Predná päta sa dvíha zo zeme.', 'Krok je krátky a telo padá dopredu.'),
    en: w('Lunge', 'Stand tall, feet hip-width apart.', 'Take a long step and lower until both knees are at about 90 degrees.', 'Push back with the front leg, then switch sides.', 'The front heel comes off the floor.', 'The step is too short and you tip forward.')
  },
  'lunge-walk': {
    sk: w('Výpady v chôdzi', 'Stoj rovno a pozeraj sa pred seba.', 'Vykroč a klesni, zadné koleno ostane tesne nad zemou.', 'Odraz sa a plynule vykroč druhou nohou.', 'Zadným kolenom búchaš o zem.', 'Kráčaš po jednej čiare a strácaš rovnováhu.'),
    en: w('Walking lunge', 'Stand tall and look ahead.', 'Step forward and lower. The back knee stops just above the floor.', 'Push off and step straight into the next one.', 'The back knee hits the floor.', 'Walking on a tightrope, so you lose balance.')
  },
  'bulgarian': {
    sk: w('Bulharský drep', 'Priehlavok zadnej nohy polož na lavičku, predná je dosť ďaleko.', 'Klesaj rovno dole, váha je na prednej nohe.', 'Zatlač do prednej päty a postav sa.', 'Odrážaš sa zadnou nohou.', 'Predná noha je priblízko a päta sa dvíha.'),
    en: w('Bulgarian split squat', 'Rest the top of your back foot on a bench, front foot well ahead.', 'Lower straight down with your weight on the front leg.', 'Drive through the front heel and stand up.', 'Pushing off the back leg.', 'The front foot is too close and the heel lifts.')
  },
  'leg-press': {
    sk: w('Leg press', 'Chodidlá daj na šírku ramien, chrbát a zadok sú opreté.', 'Spúšťaj plošinu, kým zadok ostáva na sedadle.', 'Vytlač ju späť, ale kolená úplne nezamkni.', 'Zadok sa odlepí a spodok chrbta sa ohne.', 'Kolená hore prudko zamkneš.'),
    en: w('Leg press', 'Feet shoulder-width apart, back and hips against the pad.', 'Lower the platform only while your hips stay on the seat.', 'Press it back up without locking your knees.', 'Hips roll off the seat and the lower back rounds.', 'Snapping the knees straight at the top.')
  },
  'leg-curl': {
    sk: w('Zakopávanie na stroji', 'Ľahni si na brucho, valec je tesne nad pätami.', 'Ohni kolená a pritiahni päty k zadku.', 'Spúšťaj pomaly, asi dva razy pomalšie než hore.', 'Boky sa dvíhajú z lavice.', 'Závažie dole len pustíš.'),
    en: w('Lying leg curl', 'Lie face down with the pad just above your heels.', 'Bend your knees and pull your heels to your glutes.', 'Lower slowly, about twice as slow as the way up.', 'Hips lift off the bench.', 'Letting the weight just drop.')
  },
  'calf-raise': {
    sk: w('Výpony na lýtka', 'Stoj rovno, chodidlá na šírku bokov.', 'Zdvihni sa na špičky čo najvyššie a chvíľu vydrž.', 'Pomaly spusti päty na zem.', 'Hopkáš rýchlo a bez výdrže.', 'Členky sa vytáčajú von.'),
    en: w('Calf raise', 'Stand tall, feet hip-width apart.', 'Rise onto your toes as high as you can and pause.', 'Lower your heels slowly to the floor.', 'Bouncing fast with no pause.', 'Ankles roll outward.')
  },
  'calf-support': {
    sk: w('Výpony na lýtka s oporou', 'Zľahka sa pridrž stola alebo steny.', 'Zdvihni sa na špičky a chvíľu vydrž.', 'Pomaly spusti päty na zem.', 'Opieraš sa celou váhou o ruky.', 'Hopkáš rýchlo a bez výdrže.'),
    en: w('Supported calf raise', 'Hold a table or wall lightly.', 'Rise onto your toes and pause.', 'Lower your heels slowly to the floor.', 'Leaning your whole weight on your hands.', 'Bouncing fast with no pause.')
  },
  'leg-lift': {
    sk: w('Zdvihy vystretej nohy', 'Ľahni si, jednu nohu pokrč, druhú nechaj vystretú.', 'Zatni stehno a zdvihni vystretú nohu do výšky druhého kolena.', 'Pomaly ju spusti, kým sa takmer nedotkne zeme.', 'Dvíhaná noha sa krčí v kolene.', 'Spodok chrbta sa odlepí od zeme.'),
    en: w('Straight leg raise', 'Lie down with one knee bent and the other leg straight.', 'Tighten your thigh and lift the straight leg to the height of the other knee.', 'Lower it slowly until it almost touches the floor.', 'The lifted leg bends at the knee.', 'The lower back comes off the floor.')
  },
  'hinge': {
    sk: w('Predklon s rovným chrbtom', 'Stoj na šírku bokov, kolená mierne povolené.', 'Tlač zadok dozadu, akoby si ním zatváral dvere. Chrbát je rovný.', 'Keď cítiš zadné stehná, zatni zadok a postav sa.', 'Ohýbaš chrbát namiesto bokov.', 'Robíš z toho drep a kolená idú dopredu.'),
    en: w('Hip hinge', 'Stand hip-width apart with soft knees.', 'Push your hips back as if closing a door with them. Keep your back flat.', 'When you feel your hamstrings, squeeze your glutes and stand up.', 'Bending your back instead of your hips.', 'Turning it into a squat with the knees moving forward.')
  },
  'rdl': {
    sk: w('Rumunský mŕtvy ťah', 'Drž činku pri stehnách, kolená mierne povolené.', 'Zadok ide dozadu a činka kĺže tesne pri nohách.', 'Pod kolenami sa zastav, zatni zadok a postav sa.', 'Chrbát sa hrbí a činka je ďaleko od nôh.', 'Hore sa zakláňaš dozadu.'),
    en: w('Romanian deadlift', 'Hold the bar at your thighs, knees soft.', 'Push your hips back and slide the bar close to your legs.', 'Stop below your knees, squeeze your glutes and stand up.', 'The back rounds and the bar drifts away from your legs.', 'Leaning back at the top.')
  },
  'bridge': {
    sk: w('Mostík na zadok', 'Ľahni si na chrbát, kolená pokrč, päty blízko zadku.', 'Zatni zadok a zdvihni boky, kým telo nie je rovné od ramien po kolená.', 'Chvíľu vydrž a pomaly klesni.', 'Prehýbaš sa v krížoch.', 'Tlačíš zo špičiek namiesto z piat.'),
    en: w('Glute bridge', 'Lie on your back, knees bent, heels close to your glutes.', 'Squeeze your glutes and lift until your body is straight from shoulders to knees.', 'Pause, then lower slowly.', 'Arching your lower back.', 'Pushing from your toes instead of your heels.')
  },
  'bridge-single': {
    sk: w('Mostík na jednej nohe', 'Ľahni si, jednu nohu pokrč a druhú zdvihni.', 'Zatlač do päty a zdvihni boky, obe strany v jednej výške.', 'Chvíľu vydrž, pomaly klesni a potom vymeň nohy.', 'Jeden bok padá nižšie.', 'Pomáhaš si švihom zdvihnutej nohy.'),
    en: w('Single-leg glute bridge', 'Lie down, bend one knee and lift the other leg.', 'Push through your heel and lift, keeping both hips level.', 'Pause, lower slowly, and later switch legs.', 'One hip drops lower.', 'Swinging the lifted leg for help.')
  },
  'hip-thrust': {
    sk: w('Hip thrust s činkou', 'Lopatky opri o lavičku, činku s mäkkou podložkou polož na boky.', 'Zatlač do piat a zdvihni boky, brada ostáva pri hrudníku.', 'Hore zatni zadok, predkolenia sú zvislo, a klesni.', 'Prehýbaš sa v krížoch.', 'Chodidlá sú priďaleko alebo priblízko.'),
    en: w('Barbell hip thrust', 'Upper back on a bench, padded bar across your hips.', 'Push through your heels and lift, chin tucked.', 'Squeeze at the top with shins vertical, then lower.', 'Arching your lower back.', 'Feet too far away or too close.')
  },
  'kickback': {
    sk: w('Zanožovanie na kladke', 'Lanko pripni na členok a pridrž sa stroja.', 'Zatni zadok a posuň nohu dozadu, trup sa nehýbe.', 'Pomaly vráť nohu späť.', 'Prehýbaš chrbát, aby noha išla vyššie.', 'Nohou len švihneš.'),
    en: w('Cable kickback', 'Attach the cable to your ankle and hold the machine.', 'Squeeze your glute and move the leg back. Keep your torso still.', 'Bring the leg back slowly.', 'Arching your back to lift the leg higher.', 'Just swinging the leg.')
  },
  'pull-up': {
    sk: w('Zhyb', 'Zaves sa nadhmatom trochu širšie než ramená.', 'Stiahni ramená dole a ťahaj hrudník k hrazde, kým je brada nad ňou.', 'Spúšťaj sa pomaly do vystretých rúk.', 'Hojdáš sa a kopeš nohami.', 'Robíš len polovicu pohybu.'),
    en: w('Pull-up', 'Hang with palms facing away, a bit wider than your shoulders.', 'Pull your shoulders down and your chest to the bar until your chin is over it.', 'Lower slowly until your arms are straight.', 'Swinging and kicking.', 'Doing only half the movement.')
  },
  'chin-up': {
    sk: w('Zhyb podhmatom', 'Zaves sa dlaňami k sebe, na šírku ramien.', 'Ťahaj lakte dole k rebrám, kým je brada nad hrazdou.', 'Spúšťaj sa pomaly do vystretých rúk.', 'Hojdáš sa a kopeš nohami.', 'Krk naťahuješ, aby si bradou dočiahol.'),
    en: w('Chin-up', 'Hang with palms facing you, shoulder-width apart.', 'Pull your elbows down to your ribs until your chin is over the bar.', 'Lower slowly until your arms are straight.', 'Swinging and kicking.', 'Stretching your neck to reach the bar.')
  },
  'pulldown': {
    sk: w('Sťahovanie kladky', 'Sadni si, stehná zapri pod valec a chyť tyč širšie než ramená.', 'Stiahni ju k hornej časti hrudníka, lakte idú dole.', 'Pomaly ju pusti hore do vystretých rúk.', 'Sťahuješ tyč za hlavu.', 'Zakláňaš sa a ťaháš švihom.'),
    en: w('Lat pulldown', 'Sit with your thighs under the pad and grip wider than your shoulders.', 'Pull the bar to your upper chest, elbows going down.', 'Let it rise slowly until your arms are straight.', 'Pulling the bar behind your head.', 'Leaning back and using momentum.')
  },
  'row-bar': {
    sk: w('Príťahy činky v predklone', 'Predkloň sa v bokoch, chrbát rovný, činka visí pod ramenami.', 'Pritiahni ju k bruchu a stiahni lopatky k sebe.', 'Pomaly ju spusti, trup sa nehýbe.', 'Chrbát sa hrbí.', 'Pri každom ťahu sa dvíhaš trupom.'),
    en: w('Bent-over barbell row', 'Hinge at your hips, back flat, bar hanging under your shoulders.', 'Pull it to your belly and squeeze your shoulder blades.', 'Lower slowly and keep your torso still.', 'The back rounds.', 'Standing up a little with every pull.')
  },
  'row-body': {
    sk: w('Príťahy pod hrazdou', 'Zaves sa pod nízku pevnú hrazdu, telo je rovné, päty na zemi.', 'Pritiahni hrudník k hrazde, lopatky k sebe.', 'Pomaly sa spusti. Čím si strmšie, tým je to ľahšie.', 'Boky padajú dole.', 'Hrazda alebo stôl nie sú pevné. Najprv ich vyskúšaj.'),
    en: w('Inverted row', 'Hang under a low, solid bar, body straight, heels on the floor.', 'Pull your chest to the bar and squeeze your shoulder blades.', 'Lower slowly. The more upright you are, the easier it is.', 'Hips sag.', 'The bar or table is not solid. Test it first.')
  },
  'row-cable': {
    sk: w('Príťahy kladky v sede', 'Seď vzpriamene, kolená mierne pokrčené.', 'Pritiahni rukoväť k bruchu, lakte idú popri tele.', 'Pomaly vystri ruky, chrbát ostáva rovný.', 'Kývaš sa dopredu a dozadu.', 'Dvíhaš ramená k ušiam.'),
    en: w('Seated cable row', 'Sit tall with your knees slightly bent.', 'Pull the handle to your belly, elbows close to your body.', 'Straighten your arms slowly and keep your back flat.', 'Rocking back and forth.', 'Shrugging your shoulders to your ears.')
  },
  'row-band': {
    sk: w('Príťahy gumy v sede', 'Sadni si, nohy takmer vystri a gumu zachyť o chodidlá.', 'Pritiahni ju k bruchu, lakte popri tele a lopatky k sebe.', 'Pomaly povoľ, chrbát ostáva rovný.', 'Sedíš zhrbene.', 'Guma je poškodená alebo sa môže zošmyknúť.'),
    en: w('Seated band row', 'Sit with legs almost straight and loop the band around your feet.', 'Pull it to your belly, elbows close, shoulder blades together.', 'Release slowly and keep your back flat.', 'Sitting hunched over.', 'The band is damaged or can slip off.')
  },
  'face-pull': {
    sk: w('Face pull', 'Kladku nastav do výšky tváre a chyť lano oboma rukami.', 'Ťahaj lano k tvári, lakte idú do strán a dozadu.', 'Chvíľu vydrž a pomaly vystri ruky.', 'Váha je ťažká a zakláňaš sa.', 'Lakte padajú dole.'),
    en: w('Face pull', 'Set the cable at face height and hold the rope with both hands.', 'Pull the rope to your face, elbows going out and back.', 'Pause, then straighten your arms slowly.', 'The weight is too heavy and you lean back.', 'Elbows drop.')
  },
  'superman': {
    sk: w('Superman', 'Ľahni si na brucho, ruky vystri pred seba.', 'Naraz mierne zdvihni ruky, hrudník aj nohy.', 'Sekundu vydrž a pomaly sa polož.', 'Dvíhaš sa prudko a príliš vysoko.', 'Zakláňaš hlavu, pozeraj sa do zeme.'),
    en: w('Superman', 'Lie face down with your arms in front of you.', 'Lift your arms, chest and legs a little at the same time.', 'Hold for a second and lower slowly.', 'Jerking up too high.', 'Throwing your head back. Look at the floor.')
  },
  'push-up': {
    sk: w('Klik', 'Dlane daj pod ramená, telo je rovné od hlavy po päty.', 'Klesaj, kým je hrudník tesne nad zemou. Lakte smerujú šikmo dozadu.', 'Zatlač do zeme a vystri ruky.', 'Boky padajú a kríže sa prehýbajú.', 'Lakte trčia kolmo do strán.'),
    en: w('Push-up', 'Hands under your shoulders, body straight from head to heels.', 'Lower until your chest is just above the floor. Elbows point back at an angle.', 'Push the floor away and straighten your arms.', 'Hips sag and the lower back arches.', 'Elbows flare straight out to the sides.')
  },
  'push-up-wall': {
    sk: w('Klik o stenu', 'Opri dlane o stenu vo výške hrudníka a odstúp na krok.', 'Ohni lakte a približuj sa rovným telom k stene.', 'Odtlač sa späť.', 'Dopredu ide len hlava alebo zadok trčí dozadu.', 'Stojíš na šmykľavej podlahe.'),
    en: w('Wall push-up', 'Hands on the wall at chest height, one step away.', 'Bend your elbows and bring your straight body to the wall.', 'Push yourself back.', 'Only the head goes forward, or the hips stick out.', 'Standing on a slippery floor.')
  },
  'bench': {
    sk: w('Bench press', 'Lopatky stiahni k sebe a dole, chodidlá pevne na zemi.', 'Spúšťaj činku na stred hrudníka, lakte šikmo k telu.', 'Vytlač ju späť nad ramená.', 'Činku si odrážaš od hrudníka.', 'Cvičíš ťažké váhy bez istenia.'),
    en: w('Bench press', 'Pull your shoulder blades together and down, feet firm on the floor.', 'Lower the bar to mid-chest, elbows at an angle to your body.', 'Press it back up over your shoulders.', 'Bouncing the bar off your chest.', 'Lifting heavy without a spotter.')
  },
  'incline': {
    sk: w('Tlaky na šikmej lavici', 'Lavicu nastav asi na 30 stupňov, jednoručky drž nad hrudníkom.', 'Spúšťaj ich k hornej časti hrudníka.', 'Vytlač ich späť nad ramená.', 'Lavica je príliš strmá a robia len ramená.', 'Chrbát sa veľmi prehýba.'),
    en: w('Incline dumbbell press', 'Set the bench to about 30 degrees, dumbbells above your chest.', 'Lower them to your upper chest.', 'Press them back up over your shoulders.', 'The bench is too steep, so only the shoulders work.', 'Arching the back a lot.')
  },
  'fly': {
    sk: w('Rozpažovanie', 'Ľahni si na lavicu, činky drž nad hrudníkom, lakte mierne ohnuté.', 'Otváraj ruky do strán oblúkom, kým cítiš prsia.', 'Rovnakým oblúkom ich spoj, akoby si niekoho objímal.', 'Spúšťaš činky pod úroveň hrudníka.', 'Ruky sú celkom vystreté a trpia lakte.'),
    en: w('Dumbbell fly', 'Lie on a bench, dumbbells above your chest, elbows slightly bent.', 'Open your arms in an arc until you feel your chest.', 'Close them in the same arc, like a hug.', 'Lowering the dumbbells below chest level.', 'Arms fully straight, which strains the elbows.')
  },
  'press': {
    sk: w('Tlaky nad hlavu', 'Jednoručky drž pri ramenách, zatni brucho a zadok.', 'Vytlač ich nad hlavu do takmer vystretých rúk.', 'Pomaly ich spusti k ramenám.', 'Zakláňaš sa a prehýbaš kríže.', 'Ramená dvíhaš k ušiam už na začiatku.'),
    en: w('Overhead press', 'Hold the dumbbells at your shoulders, core and glutes tight.', 'Press them overhead until your arms are almost straight.', 'Lower them slowly to your shoulders.', 'Leaning back and arching your lower back.', 'Shrugging to your ears from the start.')
  },
  'pike': {
    sk: w('Pike klik', 'Z polohy na klik zdvihni zadok vysoko, telo je ako strieška.', 'Ohni lakte a spúšťaj hlavu k zemi kúsok pred dlane.', 'Zatlač ramenami späť hore.', 'Zadok klesne a je z toho obyčajný klik.', 'Hlavou narazíš na zem.'),
    en: w('Pike push-up', 'From a push-up position lift your hips high, like a roof.', 'Bend your elbows and lower your head just in front of your hands.', 'Press back up with your shoulders.', 'Hips drop and it becomes a normal push-up.', 'Hitting the floor with your head.')
  },
  'lateral': {
    sk: w('Upažovanie', 'Stoj rovno s ľahkými činkami pri tele.', 'Dvíhaj ruky do strán najviac po výšku ramien.', 'Spúšťaj pomaly.', 'Činky sú ťažké a pomáhaš si švihom.', 'Dvíhaš ramená k ušiam.'),
    en: w('Lateral raise', 'Stand tall with light dumbbells at your sides.', 'Raise your arms out to shoulder height at most.', 'Lower slowly.', 'The weights are too heavy and you swing.', 'Shrugging your shoulders to your ears.')
  },
  'front-raise': {
    sk: w('Predpažovanie', 'Stoj rovno, ľahké činky drž pred stehnami.', 'Dvíhaj ruky pred seba po výšku ramien.', 'Spúšťaj pomaly.', 'Zakláňaš sa a hádžeš činky hore.', 'Spúšťaš ich bez brzdenia.'),
    en: w('Front raise', 'Stand tall with light dumbbells in front of your thighs.', 'Raise your arms in front of you to shoulder height.', 'Lower slowly.', 'Leaning back and throwing the weights up.', 'Dropping them without control.')
  },
  'rotation': {
    sk: w('Vytáčanie predlaktia s gumou', 'Lakeť drž pri tele v pravom uhle, guma ide popred brucho.', 'Vytáčaj predlaktie von, lakeť ostáva na mieste.', 'Pomaly sa vráť. Stačí ľahká guma.', 'Lakeť sa odlepuje od tela.', 'Otáčaš celý trup.'),
    en: w('Band external rotation', 'Elbow at your side, bent 90 degrees, band across your belly.', 'Turn your forearm outward and keep the elbow in place.', 'Return slowly. A light band is enough.', 'The elbow drifts away from your body.', 'Turning your whole torso.')
  },
  'curl': {
    sk: w('Bicepsový zdvih', 'Stoj rovno, lakte pri tele, dlane dopredu.', 'Ohni lakte a zdvihni činky k ramenám.', 'Pomaly ich spusti do vystretých rúk.', 'Zakláňaš sa a hádžeš činky švihom.', 'Lakte utekajú dopredu.'),
    en: w('Biceps curl', 'Stand tall, elbows at your sides, palms forward.', 'Bend your elbows and lift the dumbbells to your shoulders.', 'Lower slowly until your arms are straight.', 'Leaning back and swinging the weights.', 'Elbows drift forward.')
  },
  'hammer': {
    sk: w('Kladivový zdvih', 'Drž činky ako kladivo, palce hore a dlane k telu.', 'Ohni lakte a zdvihni činky, zápästia neotáčaj.', 'Pomaly ich spusti.', 'Pomáhaš si švihom trupu.', 'Zápästia sa lámu.'),
    en: w('Hammer curl', 'Hold the dumbbells like hammers, thumbs up, palms facing in.', 'Bend your elbows and lift without turning your wrists.', 'Lower slowly.', 'Swinging your torso.', 'Wrists bend.')
  },
  'pushdown': {
    sk: w('Stláčanie kladky', 'Lakte pritlač k telu, trup je mierne naklonený.', 'Zatlač rukoväť dole, kým ruky nie sú vystreté.', 'Pomaly ju pusti hore, lakte ostávajú na mieste.', 'Lakte idú do strán a dopredu.', 'Tlačíš celým telom.'),
    en: w('Triceps pushdown', 'Elbows tight to your body, torso leaning slightly.', 'Push the handle down until your arms are straight.', 'Let it rise slowly and keep your elbows in place.', 'Elbows move out and forward.', 'Pushing with your whole body.')
  },
  'dips': {
    sk: w('Tricepsové kliky na lavičke', 'Chyť okraj lavičky pri bokoch, zadok je tesne pred ňou.', 'Ohni lakte dozadu a klesaj, najviac po pravý uhol.', 'Zatlač do dlaní a vystri ruky.', 'Klesáš príliš hlboko a trpia ramená.', 'Zadok je ďaleko od lavičky.'),
    en: w('Bench dip', 'Grip the bench edge by your hips, glutes just in front of it.', 'Bend your elbows back and lower to 90 degrees at most.', 'Push through your palms and straighten your arms.', 'Going too deep, which strains the shoulders.', 'Hips too far from the bench.')
  },
  'plank': {
    sk: w('Plank', 'Lakte daj pod ramená, opri sa o predlaktia a špičky.', 'Zatni brucho a zadok, telo je jedna priamka.', 'Plynulo dýchaj a skonči, keď tvar neudržíš.', 'Boky padajú a kríže sa prehýbajú.', 'Zadržiavaš dych.'),
    en: w('Plank', 'Elbows under your shoulders, resting on forearms and toes.', 'Tighten your core and glutes. Your body is one line.', 'Keep breathing and stop when you lose the shape.', 'Hips sag and the lower back arches.', 'Holding your breath.')
  },
  'side-plank': {
    sk: w('Bočný plank', 'Ľahni si na bok, lakeť je pod ramenom a nohy na sebe.', 'Zdvihni boky, telo je rovné od hlavy po päty.', 'Vydrž a dýchaj, pomaly klesni a vymeň strany.', 'Boky klesajú k zemi.', 'Trup sa pretáča dopredu.'),
    en: w('Side plank', 'Lie on your side, elbow under your shoulder, legs stacked.', 'Lift your hips until your body is straight from head to heels.', 'Hold and breathe, lower slowly, then switch sides.', 'Hips sink to the floor.', 'The torso rolls forward.')
  },
  'leg-raise': {
    sk: w('Zdvihy nôh v ľahu', 'Ľahni si na chrbát a kríže pritlač k zemi.', 'Dvíhaj takmer vystreté nohy, kým nesmerujú hore.', 'Spúšťaj len tak nízko, kým kríže ostávajú na zemi.', 'Kríže sa odlepia a chrbát sa prehne.', 'Nohy pustíš dole rýchlo.'),
    en: w('Lying leg raise', 'Lie on your back and press your lower back into the floor.', 'Lift your almost straight legs until they point up.', 'Lower only as far as your lower back stays down.', 'The lower back lifts and arches.', 'Dropping your legs fast.')
  },
  'dead-bug': {
    sk: w('Dead bug', 'Ľahni si, ruky smerujú hore a kolená sú nad bokmi.', 'Naraz spúšťaj jednu ruku za hlavu a opačnú nohu dopredu.', 'Vráť sa do stredu a vystriedaj strany.', 'Kríže sa odlepia od zeme.', 'Ideš rýchlo a bez dýchania.'),
    en: w('Dead bug', 'Lie down, arms pointing up, knees over your hips.', 'Lower one arm behind your head and the opposite leg forward.', 'Return to the middle and switch sides.', 'The lower back lifts off the floor.', 'Rushing and not breathing.')
  },
  'dead-bug-legs': {
    sk: w('Dead bug bez rúk', 'Ľahni si, ruky nechaj pri tele a kolená zdvihni nad boky.', 'Vystieraj jednu nohu tesne nad zem.', 'Vráť ju späť a vystriedaj nohy.', 'Kríže sa odlepia od zeme.', 'Ideš rýchlo a bez dýchania.'),
    en: w('Dead bug, legs only', 'Lie down, arms at your sides, knees over your hips.', 'Straighten one leg until it is just above the floor.', 'Bring it back and switch legs.', 'The lower back lifts off the floor.', 'Rushing and not breathing.')
  },
  'bicycle': {
    sk: w('Bicykel na brucho', 'Ľahni si, ruky zľahka pri hlave a lopatky nad zemou.', 'Otoč trup a približuj lakeť k opačnému kolenu, druhú nohu vystri.', 'Plynulo vystriedaj strany.', 'Ťaháš si hlavu rukami.', 'Ideš rýchlo a trup sa neotáča.'),
    en: w('Bicycle crunch', 'Lie down, hands lightly by your head, shoulder blades off the floor.', 'Turn your torso and bring an elbow toward the opposite knee. Straighten the other leg.', 'Switch sides smoothly.', 'Pulling your head with your hands.', 'Rushing without turning your torso.')
  },
  'bird-dog': {
    sk: w('Bird-dog', 'Kľakni si na štyri, dlane pod ramená a kolená pod boky.', 'Vystri jednu ruku dopredu a opačnú nohu dozadu, najviac po výšku trupu.', 'Chvíľu vydrž, vráť sa a vystriedaj strany.', 'Nohu dvíhaš privysoko a prehýbaš kríže.', 'Boky sa nakláňajú do strany.'),
    en: w('Bird dog', 'On all fours, hands under shoulders and knees under hips.', 'Reach one arm forward and the opposite leg back, no higher than your torso.', 'Pause, return and switch sides.', 'Lifting the leg too high and arching your back.', 'Hips tilt to one side.')
  },
  'climber': {
    sk: w('Horolezec', 'Postav sa do polohy na klik, ruky pod ramenami.', 'Pritiahni jedno koleno k hrudníku.', 'V rýchlom rytme nohy striedaj, boky držia výšku.', 'Zadok vyskakuje hore.', 'Ramená utekajú za dlane.'),
    en: w('Mountain climber', 'Start in a push-up position, hands under your shoulders.', 'Bring one knee toward your chest.', 'Switch legs quickly and keep your hips level.', 'Hips bounce up.', 'Shoulders drift behind your hands.')
  },
  'deadlift': {
    sk: w('Mŕtvy ťah zo zeme', 'Činka je nad stredom chodidla, tesne pri holeniach. Chrbát je rovný a brucho pevné.', 'Zatlač nohami do zeme. Boky a ramená idú hore naraz, činka kĺže pri nohách.', 'Hore stoj rovno, potom pošli boky dozadu a polož činku tou istou cestou.', 'Chrbát sa hrbí.', 'Činka sa vzďaľuje od nôh alebo ju trhneš zo zeme.'),
    en: w('Conventional deadlift', 'The bar is over mid-foot, close to your shins. Back flat, core tight.', 'Push the floor away. Hips and shoulders rise together and the bar stays close.', 'Stand tall, then send your hips back and lower the bar the same way.', 'The back rounds.', 'The bar drifts away from your legs, or you jerk it off the floor.')
  },
  'goblet': {
    sk: w('Goblet drep', 'Drž jednu činku zvislo pri hrudníku oboma rukami.', 'Sadaj si dole s hrudníkom hore, kolená idú smerom k špičkám.', 'Zatlač do celého chodidla a postav sa.', 'Kolená padajú dovnútra.', 'Činka sa vzďaľuje od tela a ťahá ťa dopredu.'),
    en: w('Goblet squat', 'Hold one dumbbell upright at your chest with both hands.', 'Sit down with your chest up, knees following your toes.', 'Push through your whole foot and stand up.', 'Knees cave in.', 'The weight drifts away and pulls you forward.')
  },
  'step-up': {
    sk: w('Výstup na lavičku', 'Celé chodidlo polož na pevnú lavičku, činky visia pri tele.', 'Zatlač do hornej nohy a vystúp hore.', 'Pomaly zostúp, spodná noha ide na zem prvá.', 'Odrážaš sa spodnou nohou.', 'Lavička sa hýbe alebo je privysoká.'),
    en: w('Dumbbell step-up', 'Place your whole foot on a solid bench, dumbbells at your sides.', 'Push through the top leg and step up.', 'Step back down slowly with the trailing leg first.', 'Pushing off the bottom leg.', 'The bench moves or is too high.')
  },
  'leg-extension': {
    sk: w('Predkopávanie na stroji', 'Opri si chrbát, valec je nad priehlavkom a kolená sú pri osi stroja.', 'Pomaly vystieraj nohy, kým sú takmer rovné.', 'Spúšťaj pomaly späť do pravého uhla.', 'Kolená hore prudko zamkneš.', 'Zadok sa dvíha zo sedadla.'),
    en: w('Leg extension', 'Back against the pad, roller just above your feet, knees in line with the machine\'s pivot.', 'Slowly straighten your legs until they are almost straight.', 'Lower slowly back to a right angle.', 'Snapping the knees straight.', 'Hips lift off the seat.')
  },
  'calf-seated': {
    sk: w('Výpony v sede', 'Špičky sú na stupienku, opierka leží nad kolenami a päty sú nízko.', 'Zdvihni päty čo najvyššie a chvíľu vydrž.', 'Pomaly spúšťaj päty, kým cítiš natiahnuté lýtka.', 'Hopkáš rýchlo a bez výdrže.', 'Robíš len malý kúsok pohybu.'),
    en: w('Seated calf raise', 'Toes on the platform, pad above your knees, heels low.', 'Lift your heels as high as you can and pause.', 'Lower slowly until you feel your calves stretch.', 'Bouncing fast with no pause.', 'Using only a small part of the movement.')
  },
  'abductor': {
    sk: w('Odťahovanie nôh na stroji', 'Seď opretý, opierky sú na vonkajšej strane kolien.', 'Zatlač kolenami do strán a chvíľu vydrž.', 'Pomaly sa vráť, závažie nenechaj spadnúť.', 'Hádžeš nohy švihom.', 'Kývaš trupom.'),
    en: w('Hip abduction machine', 'Sit against the backrest with the pads on the outside of your knees.', 'Push your knees apart and pause.', 'Return slowly without dropping the weight.', 'Throwing your legs with momentum.', 'Rocking your torso.')
  },
  'adductor': {
    sk: w('Priťahovanie nôh na stroji', 'Seď opretý, opierky sú na vnútornej strane kolien. Rozsah nastav tak, aby to neťahalo nepríjemne.', 'Stlač kolená k sebe a chvíľu vydrž.', 'Pomaly povoľ do strán.', 'Začínaš z príliš širokej polohy.', 'Púšťaš nohy do strán bez brzdenia.'),
    en: w('Hip adduction machine', 'Sit against the backrest with the pads inside your knees. Set a range that feels comfortable.', 'Squeeze your knees together and pause.', 'Open slowly.', 'Starting from a position that is too wide.', 'Letting your legs fly open.')
  },
  'back-extension': {
    sk: w('Extenzie na rímskej stoličke', 'Opierka je pod stehnami, päty sú zapreté a telo je v jednej línii.', 'Predkloň sa v bokoch s rovným chrbtom, kým cítiš zadné stehná.', 'Zatni zadok a zdvihni sa späť do jednej línie.', 'Hore sa prehýbaš dozadu.', 'Padáš dole a odrážaš sa.'),
    en: w('45-degree back extension', 'Pad under your thighs, heels locked, body in one line.', 'Bend at your hips with a flat back until you feel your hamstrings.', 'Squeeze your glutes and rise back to one line.', 'Arching backward at the top.', 'Dropping down and bouncing.')
  },
  'row-db': {
    sk: w('Príťahy jednoručky', 'Koleno a ruku opri o lavičku, chrbát je rovný a činka visí.', 'Ťahaj lakeť hore a dozadu k boku.', 'Pomaly spusti činku a potom vymeň strany.', 'Trup sa pri ťahu vytáča.', 'Chrbát sa hrbí.'),
    en: w('One-arm dumbbell row', 'Knee and hand on the bench, back flat, dumbbell hanging.', 'Pull your elbow up and back toward your hip.', 'Lower slowly, and later switch sides.', 'Twisting your torso as you pull.', 'The back rounds.')
  },
  'row-machine': {
    sk: w('Príťahy na stroji', 'Hrudník opri o opierku a chyť rukoväti vystretými rukami.', 'Ťahaj lakte dozadu a stiahni lopatky k sebe.', 'Pomaly vystri ruky, hrudník ostáva opretý.', 'Odliepaš hrudník a zakláňaš sa.', 'Dvíhaš ramená k ušiam.'),
    en: w('Seated row machine', 'Chest against the pad, arms straight on the handles.', 'Pull your elbows back and squeeze your shoulder blades.', 'Straighten your arms slowly with your chest on the pad.', 'Pulling your chest off the pad and leaning back.', 'Shrugging your shoulders to your ears.')
  },
  'pull-up-assist': {
    sk: w('Zhyby s dopomocou', 'Kľakni si na plošinu a chyť rukoväti. Viac závažia znamená viac pomoci.', 'Stiahni ramená dole a vytiahni sa, kým je brada pri rukovätiach.', 'Spúšťaj sa pomaly do vystretých rúk.', 'Plošinou sa odrážaš.', 'Zostupuješ z plošiny bez držania.'),
    en: w('Assisted pull-up machine', 'Kneel on the pad and grab the handles. More weight means more help.', 'Pull your shoulders down and rise until your chin reaches the handles.', 'Lower slowly until your arms are straight.', 'Bouncing off the pad.', 'Stepping off the pad without holding on.')
  },
  'pulldown-straight': {
    sk: w('Sťahovanie vystretými rukami', 'Mierne sa predkloň, ruky sú takmer vystreté pred tebou.', 'Stiahni tyč oblúkom k stehnám, lakte sa nehýbu.', 'Pomaly ju pusti hore, trup ostáva na mieste.', 'Ohýbaš lakte a robíš z toho triceps.', 'Pomáhaš si kývaním trupu.'),
    en: w('Straight-arm pulldown', 'Lean forward slightly with your arms almost straight in front.', 'Pull the bar in an arc to your thighs and keep your elbows still.', 'Let it rise slowly without moving your torso.', 'Bending your elbows and turning it into a triceps exercise.', 'Rocking your torso.')
  },
  'shrug': {
    sk: w('Krčenie ramien s činkami', 'Stoj rovno, činky visia pri tele.', 'Zdvihni ramená rovno hore k ušiam a sekundu vydrž.', 'Pomaly ich spusti.', 'Krúžiš ramenami s váhou.', 'Ohýbaš lakte.'),
    en: w('Dumbbell shrug', 'Stand tall with dumbbells at your sides.', 'Lift your shoulders straight up to your ears and hold for a second.', 'Lower them slowly.', 'Rolling your shoulders with the weight.', 'Bending your elbows.')
  },
  'bench-db': {
    sk: w('Tlaky s jednoručkami na rovnej lavici', 'Ľahni si, činky drž nad hrudníkom a lopatky stiahni k sebe.', 'Spúšťaj činky k bokom hrudníka, lakte šikmo k telu.', 'Vytlač ich späť nad ramená.', 'Činky dole spadnú príliš hlboko.', 'Zápästia sa lámu dozadu.'),
    en: w('Dumbbell bench press', 'Lie down, dumbbells above your chest, shoulder blades together.', 'Lower them to the sides of your chest, elbows at an angle to your body.', 'Press them back up over your shoulders.', 'Letting the dumbbells drop too deep.', 'Wrists bend backward.')
  },
  'chest-press': {
    sk: w('Tlaky na prsia na stroji', 'Sedadlo nastav tak, aby rukoväti boli vo výške hrudníka, najviac po ramená.', 'Pomaly tlač dopredu, lakte úplne nezamkni.', 'Vráť sa pomaly, kým sú nadlaktia pri bokoch.', 'Prehýbaš chrbát a odliepaš sa od operadla.', 'Lakte idú ďaleko za telo.'),
    en: w('Chest press machine', 'Set the seat so the handles are at chest height, no higher than your shoulders.', 'Press forward slowly without locking your elbows.', 'Return slowly until your upper arms are at your sides.', 'Arching your back off the pad.', 'Elbows go far behind your body.')
  },
  'pec-deck': {
    sk: w('Rozpažovanie na stroji (motýlik)', 'Opri si chrbát, ruky sú vo výške hrudníka a lakte mierne ohnuté.', 'Spoj rukoväti pred sebou a zatni prsia.', 'Pomaly otváraj, len kým cítiš príjemné natiahnutie.', 'Otváraš ruky príliš ďaleko dozadu.', 'Ramená dvíhaš k ušiam.'),
    en: w('Pec deck fly', 'Back on the pad, hands at chest height, elbows slightly bent.', 'Bring the handles together in front and squeeze your chest.', 'Open slowly, only to a comfortable stretch.', 'Opening your arms too far back.', 'Shrugging your shoulders to your ears.')
  },
  'crossover': {
    sk: w('Kladky krížom', 'Postav sa medzi horné kladky, nakroč a lakte mierne ohni.', 'Stiahni ruky oblúkom dole a k sebe pred telom.', 'Rovnakým oblúkom ich pomaly pusti späť.', 'Tlačíš lakťami a robíš z toho tlaky.', 'Váha ťa ťahá dozadu a strácaš postoj.'),
    en: w('Cable crossover', 'Stand between two high pulleys, one foot forward, elbows slightly bent.', 'Pull your hands down and together in an arc in front of you.', 'Let them go back slowly in the same arc.', 'Pushing with your elbows like a press.', 'The weight pulls you back and you lose your stance.')
  },
  'dips-bars': {
    sk: w('Kliky na bradlách', 'Vzopri sa na vystretých rukách, ramená drž dole.', 'Mierne sa predkloň a klesaj, kým cítiš ľahké natiahnutie hrudníka.', 'Zatlač a vystri ruky.', 'Klesáš príliš hlboko a bolia ťa ramená.', 'Hojdáš sa nohami.'),
    en: w('Parallel bar dip', 'Support yourself on straight arms, shoulders down.', 'Lean forward slightly and lower until you feel a light stretch in your chest.', 'Push up until your arms are straight.', 'Going too deep so your shoulders hurt.', 'Swinging your legs.')
  },
  'shoulder-machine': {
    sk: w('Tlaky na ramená na stroji', 'Rukoväti nastav do výšky ramien alebo trochu vyššie, chrbát je opretý.', 'Vytlač ich hore a zastav tesne pred zamknutím lakťov.', 'Pomaly spusti späť k ramenám.', 'Prehýbaš sa v krížoch.', 'Ramená dvíhaš k ušiam.'),
    en: w('Shoulder press machine', 'Set the handles at shoulder height or slightly above, back on the pad.', 'Press up and stop just before your elbows lock.', 'Lower slowly to your shoulders.', 'Arching your lower back.', 'Shrugging your shoulders to your ears.')
  },
  'reverse-fly': {
    sk: w('Zapažovanie na stroji', 'Seď hrudníkom k opierke, rukoväti sú vo výške ramien.', 'Otváraj takmer vystreté ruky do strán a dozadu.', 'Pomaly sa vráť pred seba.', 'Váha je ťažká a trháš ňou.', 'Ramená dvíhaš k ušiam.'),
    en: w('Reverse fly machine', 'Sit with your chest on the pad, handles at shoulder height.', 'Open your almost straight arms out and back.', 'Return slowly to the front.', 'The weight is too heavy and you jerk it.', 'Shrugging your shoulders to your ears.')
  },
  'preacher': {
    sk: w('Bicepsový zdvih na Scottovej lavici', 'Nadlaktia polož celé na opierku, podpazušie je pri jej hornom okraji.', 'Ohýbaj lakte, kým sú predlaktia takmer zvislo.', 'Spúšťaj pomaly do takmer vystretých rúk.', 'Dole činku pustíš a lakte sa prudko vystrú.', 'Nadlaktia sa dvíhajú z opierky.'),
    en: w('Preacher curl', 'Rest your whole upper arms on the pad, armpits near its top edge.', 'Bend your elbows until your forearms are almost vertical.', 'Lower slowly until your arms are almost straight.', 'Dropping the bar so your elbows snap straight.', 'Upper arms lift off the pad.')
  },
  'curl-cable': {
    sk: w('Bicepsový zdvih na kladke', 'Postav sa k spodnej kladke, lakte sú pri tele.', 'Ohni lakte a pritiahni tyč k ramenám.', 'Pomaly vystri ruky, lanko ostáva napnuté.', 'Lakte utekajú dopredu.', 'Zakláňaš sa.'),
    en: w('Cable curl', 'Face the low pulley with your elbows at your sides.', 'Bend your elbows and bring the bar to your shoulders.', 'Straighten your arms slowly and keep the cable tight.', 'Elbows drift forward.', 'Leaning back.')
  },
  'triceps-overhead': {
    sk: w('Tricepsové tlaky za hlavou', 'Drž jednu činku oboma rukami za hlavou, lakte smerujú hore.', 'Vystri lakte a vytlač činku nad hlavu.', 'Pomaly ju spusti za hlavu, nadlaktia sa nehýbu.', 'Prehýbaš sa v krížoch.', 'Lakte sa rozbiehajú do strán.'),
    en: w('Overhead triceps extension', 'Hold one dumbbell behind your head with both hands, elbows pointing up.', 'Straighten your elbows and press the dumbbell overhead.', 'Lower it slowly behind your head and keep your upper arms still.', 'Arching your lower back.', 'Elbows flare out to the sides.')
  },
  'skull-crusher': {
    sk: w('Francúzsky tlak v ľahu', 'Ľahni si, činka je nad ramenami a ruky sú vystreté.', 'Ohýbaj len lakte a pomaly spúšťaj činku tesne za hlavu.', 'Vystri lakte, nadlaktia sa nehýbu.', 'Činku spúšťaš rýchlo smerom na tvár.', 'Lakte sa rozbiehajú do strán.'),
    en: w('Lying triceps extension', 'Lie down with the bar over your shoulders, arms straight.', 'Bend only your elbows and slowly lower the bar just behind your head.', 'Straighten your elbows and keep your upper arms still.', 'Lowering the bar fast toward your face.', 'Elbows flare out to the sides.')
  },
  'crunch-cable': {
    sk: w('Skracovačky na kladke', 'Kľakni si pod hornú kladku a lano drž pri hlave.', 'Zaobli trup a ťahaj lakte k stehnám, boky sa nehýbu.', 'Pomaly sa vráť hore.', 'Sadáš si na päty a ťaháš bokmi.', 'Ťaháš rukami namiesto brucha.'),
    en: w('Cable crunch', 'Kneel under a high pulley and hold the rope by your head.', 'Curl your torso and bring your elbows toward your thighs. Keep your hips still.', 'Come back up slowly.', 'Sitting back and pulling with your hips.', 'Pulling with your arms instead of your abs.')
  },
  'knee-raise': {
    sk: w('Zdvihy kolien vo vise', 'Zaves sa na hrazdu, ramená drž aktívne stiahnuté dole.', 'Pritiahni kolená hore a mierne podsaď panvu.', 'Pomaly spusti nohy a nehojdaj sa.', 'Hojdáš sa a dvíhaš nohy švihom.', 'Nohy pustíš dole bez brzdenia.'),
    en: w('Hanging knee raise', 'Hang from a bar and keep your shoulders pulled down.', 'Bring your knees up and tuck your pelvis slightly.', 'Lower your legs slowly without swinging.', 'Swinging and using momentum.', 'Dropping your legs without control.')
  },
  'cat-cow': {
    sk: w('Mačací chrbát', 'Na štyroch zaobli chrbát a hlavu nechaj visieť.', 'S nádychom pomaly prehni chrbát a pozri sa pred seba.', 'S výdychom ho znova zaobli.', 'Ideš rýchlo a cez bolesť.', 'Krčíš lakte namiesto chrbta.'),
    en: w('Cat-cow', 'On all fours, round your back and let your head hang.', 'Breathe in, slowly arch your back and look ahead.', 'Breathe out and round it again.', 'Going fast or through pain.', 'Bending your elbows instead of your back.')
  },
  'child': {
    sk: w('Pozícia dieťaťa', 'Začni na štyroch, palce na nohách pri sebe.', 'Sadaj si na päty a ruky nechaj ďaleko pred sebou.', 'Vydrž 20 až 30 sekúnd, dýchaj a pomaly sa vráť.', 'Tlačíš sa cez bolesť v kolenách.', 'Zadržiavaš dych.'),
    en: w('Child\'s pose', 'Start on all fours with your big toes together.', 'Sit back on your heels and leave your hands far in front.', 'Hold for 20 to 30 seconds, breathe and come back slowly.', 'Pushing through knee pain.', 'Holding your breath.')
  },
  'hip-flexor': {
    sk: w('Strečing prednej strany bokov', 'Kľakni si na jedno koleno, druhá noha je vpredu.', 'Zatni zadok a posuň boky dopredu, trup ostáva hore.', 'Vydrž 20 až 30 sekúnd a vymeň nohy.', 'Prehýbaš sa v krížoch.', 'Kľačíš na tvrdom, podlož si koleno.'),
    en: w('Hip flexor stretch', 'Kneel on one knee with the other foot in front.', 'Squeeze your glute and move your hips forward, torso tall.', 'Hold for 20 to 30 seconds and switch legs.', 'Arching your lower back.', 'Kneeling on a hard floor. Pad your knee.')
  },
  'hamstring': {
    sk: w('Strečing zadnej strany stehien', 'Jednu nohu vystri pred seba na pätu, druhú mierne pokrč.', 'Zadok posuň dozadu a predkloň sa s rovným chrbtom.', 'Vydrž 20 až 30 sekúnd a vymeň nohy.', 'Hrbíš sa, aby si dočiahol nižšie.', 'Hmkáš hore a dole.'),
    en: w('Hamstring stretch', 'Put one straight leg in front on its heel and bend the other a little.', 'Push your hips back and lean forward with a flat back.', 'Hold for 20 to 30 seconds and switch legs.', 'Rounding your back to reach lower.', 'Bouncing up and down.')
  },
  'shoulder-roll': {
    sk: w('Krúženie ramenami', 'Stoj rovno, ruky voľne visia.', 'Zdvihni ramená dopredu a hore k ušiam.', 'Pokračuj dozadu a dole. Po chvíli zmeň smer.', 'Krúžiš rýchlo a trhane.', 'Krk je stiahnutý.'),
    en: w('Shoulder rolls', 'Stand tall and let your arms hang.', 'Lift your shoulders forward and up to your ears.', 'Continue back and down. Change direction after a while.', 'Rolling fast and jerky.', 'Keeping your neck tense.')
  },
  'ankle': {
    sk: w('Rozhýbanie členka', 'Sadni si a jednu nohu mierne zdvihni pred seba.', 'Prepni špičku od seba.', 'Pritiahni ju k sebe a pokračuj pomaly.', 'Hýbeš celou nohou namiesto členka.', 'Ideš cez ostrú bolesť.'),
    en: w('Ankle mobility', 'Sit down and lift one foot slightly in front of you.', 'Point your toes away from you.', 'Pull them back toward you and continue slowly.', 'Moving the whole leg instead of the ankle.', 'Pushing through sharp pain.')
  }
};

export const MUSCLE_NAMES: Record<Muscle, Record<Lang, string>> = {
  quads: { sk: 'predné stehná', en: 'quads' }, adductors: { sk: 'vnútorné stehná', en: 'inner thighs' }, hams: { sk: 'zadné stehná', en: 'hamstrings' }, glutes: { sk: 'zadok', en: 'glutes' },
  calves: { sk: 'lýtka', en: 'calves' }, chest: { sk: 'prsia', en: 'chest' }, lats: { sk: 'široký chrbát', en: 'lats' },
  upback: { sk: 'lopatky', en: 'upper back' }, lowback: { sk: 'spodný chrbát', en: 'lower back' }, abs: { sk: 'brucho', en: 'abs' },
  obliques: { sk: 'šikmé brucho', en: 'obliques' }, shoulders: { sk: 'ramená', en: 'shoulders' }, biceps: { sk: 'biceps', en: 'biceps' }, triceps: { sk: 'triceps', en: 'triceps' }
};
export const GEAR_NAMES: Record<Gear, Record<Lang, string>> = {
  body: { sk: 'Kalistenika', en: 'Calisthenics' }, gym: { sk: 'Fitko', en: 'Gym' }, band: { sk: 'Guma', en: 'Band' }
};
export const AREA_NAMES: Record<Area, Record<Lang, string>> = {
  legs: { sk: 'Nohy', en: 'Legs' }, glutes: { sk: 'Zadok', en: 'Glutes' }, back: { sk: 'Chrbát', en: 'Back' }, chest: { sk: 'Prsia', en: 'Chest' },
  shoulders: { sk: 'Ramená', en: 'Shoulders' }, arms: { sk: 'Ruky', en: 'Arms' }, core: { sk: 'Brucho', en: 'Core' }, mobility: { sk: 'Mobilita', en: 'Mobility' }
};
