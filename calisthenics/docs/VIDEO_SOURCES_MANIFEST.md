# Video sources manifest (draft)

Checked 2026-12-30 with YouTube's oEmbed endpoint: 109 of 111 candidate videos answered 200 and
2 were rejected (`_z6JgP219T8` 404, `5KYLaU6Lg2E` 401). All 55 exercises have at least one
working candidate. Full data: `research/youtube_verified.json`.

**What this proves:** the video exists and its owner allows embedding.
**What it does not prove:** good form, length, camera angle, age limits or region limits. No video
has been watched yet, so the first choice below is provisional. Each one needs a human look before release.

Playback type for every row is `embed-iframe`. Licence: standard YouTube embed, owned by the channel.

## Player rules (read 2026-12-30)

Sources: [required minimum functionality](https://developers.google.com/youtube/terms/required-minimum-functionality),
[developer policies](https://developers.google.com/youtube/terms/developer-policies),
[player parameters](https://developers.google.com/youtube/player_parameters).

| Feature in the brief | On YouTube embeds |
|---|---|
| Offline playback or caching | Not allowed without YouTube's written approval |
| Captions or cues drawn over the video | Not allowed; put them beside or below the player |
| Mirror / flip | Treated as not allowed ("modify, build upon, or block any portion"); our reading |
| Speed, loop a section, jump to a point | Planned through the player's own controls and API, with buttons outside the player |
| Autoplay | Only when more than half the player is visible |
| Size | At least 200 x 200 px; 480 x 270 recommended for 16:9 |
| Referer header | Must be sent, so no `no-referrer` policy on the page |

Mirror, caption overlay and offline video stay available for clips we own or that carry an open licence.

## First choice per exercise (provisional)

| Exercise | Video | Channel | Working alternates |
|---|---|---|---|
| wall push-up | [Wall Pushup](https://www.youtube.com/watch?v=dhjjqFfUVlg) | [The Center at Belvedere - Charlottesville, VA](https://www.youtube.com/@thecenteratbelvedere-charl1711) | 2 |
| incline push-up | [How to Do: INCLINE PUSH-UPS](https://www.youtube.com/watch?v=UT03_KPhoR8) | [Leap Fitness](https://www.youtube.com/@LeapFitnessOfficial) | 2 |
| knee push-up | [Knee Push-Ups: Correct Technique for Your Upper Body](https://www.youtube.com/watch?v=gpT42UP9YKU) | [Yazen Health](https://www.youtube.com/@yazenhealth) | 1 |
| full push-up | [The Perfect Push Up / Do it right!](https://www.youtube.com/watch?v=IODxDxX7oi4) | [Calisthenicmovement](https://www.youtube.com/@calimove) | 1 |
| diamond push-up | [How to Perform Diamond Push Ups / Bodyweight Exercise Tutorial](https://www.youtube.com/watch?v=ZR5U3sb-KeE) | [Buff Dudes Workouts](https://www.youtube.com/@BuffDudesWorkouts) | 1 |
| decline push-up | [How to do a Decline Push-Up](https://www.youtube.com/watch?v=aq2xZxfrQlM) | [National Academy of Sports Medicine (NASM)](https://www.youtube.com/@NasmOrgPersonalTrainer) | 1 |
| archer push-up | [Archer Push Ups - The CORRECT Way!](https://www.youtube.com/watch?v=91e47oNbSdA) | [Tykato Fitness](https://www.youtube.com/@tykato) | 1 |
| pseudo-planche push-up | [Pseudo Planche Push Ups Tutorial](https://www.youtube.com/watch?v=VJd_q5w-VeY) | [Vitaly Pavlenko](https://www.youtube.com/@vitalypavlenko2896) | 1 |
| one-arm push-up | [The One Arm Pushup / Beginner's Guide](https://www.youtube.com/watch?v=azjQG10quYw) | [Adam Frater](https://www.youtube.com/@adam_frater) | 1 |
| pike push-up | [Pike Push Up Tutorial For Beginners (With Progressions)](https://www.youtube.com/watch?v=pHR5yG6xBps) | [Gymless Fitness](https://www.youtube.com/@GymlessOfficial) | 1 |
| wall handstand push-up | [How To Do The Wall-Facing Handstand Push Up / Demo + Coaching Tips by CrossFit Games Coach](https://www.youtube.com/watch?v=LZlg4RhXNg0) | [Conquer Athlete](https://www.youtube.com/@conquerathlete1213) | 2 |
| dips | [How To Do DIPS Correctly / Maximize Gains From Dips](https://www.youtube.com/watch?v=OF6RWknZBqg) | [Vitality](https://www.youtube.com/@VitalityFitnessScience) | 1 |
| dead hang | [How to dead hang](https://www.youtube.com/watch?v=3CEmHJXbNpc) | [Adam McCubbin](https://www.youtube.com/@AdamMcCubbin) | 1 |
| scapular pull | [Scapular Pull Ups - How to do them!](https://www.youtube.com/watch?v=zbF6NPl688g) | [Triathlete's Tribe](https://www.youtube.com/@triathletestribe8072) | 1 |
| inverted row | [How To Do Inverted Rows](https://www.youtube.com/watch?v=0AsxBmXeOIo) | [PureGym](https://www.youtube.com/@PureGymVideo) | 1 |
| negative pull-up | [How To Do a Negative Pull-Up / Exercise Guide](https://www.youtube.com/watch?v=gbPURTSxQLY) | [Bodybuilding.com](https://www.youtube.com/@bodybuildingcom) | 1 |
| band-assisted pull-up | [How to do Banded Assisted Pull-Ups](https://www.youtube.com/watch?v=4yE-XGDWJPg) | [REP](https://www.youtube.com/@repfitnessequipment) | 1 |
| chin-up | [How to Perform Chin-Ups / Bodyweight Exercise Tutorial](https://www.youtube.com/watch?v=brhRXlOhsAM) | [Buff Dudes Workouts](https://www.youtube.com/@BuffDudesWorkouts) | 1 |
| pull-up | [The Perfect Pull Up  - Do it right!](https://www.youtube.com/watch?v=eGo4IYlbE5g) | [Calisthenicmovement](https://www.youtube.com/@calimove) | 1 |
| archer pull-up | [How-To: Archer Pull-Up [5 Progressions Tutorial]](https://www.youtube.com/watch?v=_LGLKUiQH5k) | [Pullup & Dip](https://www.youtube.com/@PullupDip) | 1 |
| muscle-up | [How To Muscle-Up For Beginners](https://www.youtube.com/watch?v=N4u_sP0bbWI) | [FitnessFAQs](https://www.youtube.com/@FitnessFAQs) | 1 |
| plank | [Plank - Short Demo](https://www.youtube.com/watch?v=vZ0Ois9Fli4) | [TrainHeroic](https://www.youtube.com/@TrainHeroic) | 1 |
| side plank | [How to do a Side Plank  / Proper Form & Technique / NASM](https://www.youtube.com/watch?v=44ND4bOB-T0) | [National Academy of Sports Medicine (NASM)](https://www.youtube.com/@NasmOrgPersonalTrainer) | 1 |
| hollow hold | [Hollow Body Hold Progression - Gymnastic Core Stability Exercise](https://www.youtube.com/watch?v=LlDNef_Ztsc) | [GMB Fitness (Praxis)](https://www.youtube.com/@gmbfit) | 1 |
| dead bug | [Core Exercise: Dead Bug](https://www.youtube.com/watch?v=g_BYB0R-4Ws) | [Children's Hospital Colorado](https://www.youtube.com/@childrenscolo) | 1 |
| knee raise | [Hanging Knee Raise Tutorial - True Form](https://www.youtube.com/watch?v=MRcpnl4G3YA) | [The Health Alchemist](https://www.youtube.com/@thehealthalchemist5900) | 1 |
| leg raise | [Hanging Leg Raise, Proper Form](https://www.youtube.com/watch?v=-LHetdLNhjI) | [Testosterone Nation](https://www.youtube.com/@tnation) | 1 |
| toes-to-bar | [Strict Toes to Bar](https://www.youtube.com/watch?v=UdJYY1Ilk_o) | [OPEX Fitness](https://www.youtube.com/@OPEXFitness) | 1 |
| tuck L-sit | [TUCK L-SIT](https://www.youtube.com/watch?v=iuSSvla04V8) | [Tony Workout](https://www.youtube.com/@tonylovesworkout) | 1 |
| full L-sit | [Floor L-sit Progression Tutorial by Antranik](https://www.youtube.com/watch?v=IUZJoSP66HI) | [Antranik Kizirian](https://www.youtube.com/@AntranikDotOrg) | 0 |
| dragon flag | [Dragon Flag Tutorial by Antranik](https://www.youtube.com/watch?v=moyFIvRrS0s) | [Antranik Kizirian](https://www.youtube.com/@AntranikDotOrg) | 1 |
| squat | [Bodyweight Squat: How To (3 steps to proper form)](https://www.youtube.com/watch?v=ZLJBfYF_oO0) | [Born Fitness](https://www.youtube.com/@BornFitness) | 1 |
| lunge | [Bodyweight Lunges (Exercise Library)](https://www.youtube.com/watch?v=gMaGabChpD0) | [Horton Barbell](https://www.youtube.com/@hortonbarbell) | 1 |
| split squat | [Split Squat: How To (3 steps to proper form)](https://www.youtube.com/watch?v=4aqrcebiFZo) | [Born Fitness](https://www.youtube.com/@BornFitness) | 1 |
| step-up | [How To Perform Step Ups](https://www.youtube.com/watch?v=9day6RhW8XA) | [Move With Us](https://www.youtube.com/@movewithusapp) | 1 |
| Bulgarian split squat | [Bulgarian Split Squat: How To (3 steps to proper form)](https://www.youtube.com/watch?v=YFLHDXeekVc) | [Born Fitness](https://www.youtube.com/@BornFitness) | 1 |
| assisted pistol squat | [Assisted Pistol Squat](https://www.youtube.com/watch?v=xWl2rJ2cOvk) | [Girls Gone Strong / Women's Health & Fitness](https://www.youtube.com/@GirlsGoneStrong) | 1 |
| full pistol squat | [How To PISTOL SQUAT [Full Progressions] // School of Calisthenics](https://www.youtube.com/watch?v=hHxm3VbuS-w) | [School of Calisthenics](https://www.youtube.com/@SchoolofCalisthenics) | 1 |
| glute bridge | [How to Perform the Perfect Glute Bridge](https://www.youtube.com/watch?v=OUgsJ8-Vi0E) | [Airrosti Rehab Centers](https://www.youtube.com/@airrosti) | 1 |
| single-leg bridge | [How to do a Single Leg Glute Bridge](https://www.youtube.com/watch?v=2kuTPuTBVvI) | [Ngo Okafor](https://www.youtube.com/@TheNgoEffect) | 1 |
| Nordic curl | [How to Set Up, Perform, & Program Nordic Hamstring Curls (Progressions / Regressions / Alternatives)](https://www.youtube.com/watch?v=_e9vFU9-tkc) | [E3 Rehab](https://www.youtube.com/@E3Rehab) | 1 |
| calf raise | [Standing Bodyweight Calf Raise](https://www.youtube.com/watch?v=Uyg2QR1WAq8) | [FITASTIC](https://www.youtube.com/@FeelFitastic) | 1 |
| wall handstand | [How to Do a Handstand — Easy Wall Method for Beginners](https://www.youtube.com/watch?v=sdnSvETgPbU) | [Don't You Dare!](https://www.youtube.com/@DontYouDareShorts) | 2 |
| crow / frog stand | [Frogstand & Crowstand Variations with Georgie // School of Calisthenics](https://www.youtube.com/watch?v=c_x7h7zjZRw) | [School of Calisthenics](https://www.youtube.com/@SchoolofCalisthenics) | 1 |
| tuck front lever | [Go From Zero to Tuck Front Lever / Full Guide / Front Lever Tutorial For Beginners (Calisthenics)](https://www.youtube.com/watch?v=BwhZYpIdhro) | [Ashton Fitness](https://www.youtube.com/@AshtonFitness) | 1 |
| back lever | [Back Lever Tutorial (Progressions + Training Structure)](https://www.youtube.com/watch?v=HXaG8mJmSnU) | [FitnessFAQs](https://www.youtube.com/@FitnessFAQs) | 1 |
| tuck planche | [HOW TO: Tuck Planche Tutorial Training / Progressions / BEGINNER](https://www.youtube.com/watch?v=3Nvdkrh7FP4) | [Austin Dunham](https://www.youtube.com/@Austindunhamfit) | 1 |
| human flag | [FULL Human Flag Tutorial [Reasons + Rational] // School of Calisthenics](https://www.youtube.com/watch?v=LFZEMIIlrzQ) | [School of Calisthenics](https://www.youtube.com/@SchoolofCalisthenics) | 1 |
| wrist prep | [Wrist Strength & Mobility Exercises](https://www.youtube.com/watch?v=mSZWSQSSEjE) | [GMB Fitness (Praxis)](https://www.youtube.com/@gmbfit) | 1 |
| scapular push-up | [Scap Pushups (Exercise Library)](https://www.youtube.com/watch?v=xKIDAlApnI0) | [Horton Barbell](https://www.youtube.com/@hortonbarbell) | 1 |
| band pull-apart | [Band Pull Apart - Opex Exercise Library](https://www.youtube.com/watch?v=pASXdGKh-nc) | [OPEX Fitness](https://www.youtube.com/@OPEXFitness) | 1 |
| cat-cow | [How to do a Cat Cow Stretch](https://www.youtube.com/watch?v=NMvdB11V1YE) | [Natural Health Practices](https://www.youtube.com/@NaturalHealthPractices) | 0 |
| deep squat hold | [Mobility - Deep Squat Hold](https://www.youtube.com/watch?v=D3zYzIlbjXM) | [AV High Performance Academy](https://www.youtube.com/@avhighperformanceacademy4907) | 1 |
| shoulder dislocates | [Shoulder Dislocates with a stick or PVC pipe](https://www.youtube.com/watch?v=rVBdvlriNlw) | [Tom Morrison](https://www.youtube.com/@TomMorrison) | 1 |
| ankle dorsiflexion | [Knee to Wall Ankle Mobility Drill](https://www.youtube.com/watch?v=Y1IZXkdPPdw) | [Nick Brattain](https://www.youtube.com/@nickbrattain1884) | 1 |
