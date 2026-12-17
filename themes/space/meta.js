// DEEP FIELD. A crescent moon off the top left corner, a ringed planet off the top right, star
// fields at three depths down both sides and across the top, and lunar regolith with a base dome
// and a dish antenna standing on it. It is the one theme with something in the ring: the track
// becomes an orbit and a point of light runs round it (.th-orbit).
//
// EVERY SHAPE IN HERE IS DRAWN BY THE STYLESHEET AND THERE IS NO ASSET. The stars, the moon, the
// planet, the ground, the ridge, the dome and the dish are inline SVG; the light and the motion
// are CSS. The picture layers still carry their boxes (the frame's three bands, 230x156 for the
// floor), so a PNG can be laid over one later without anything else moving. See themes/README.md
// section 5 for the swap, which is one declaration and one line of `art`.
//
// AND THE PRICE DOES NOT MOVE WHEN IT HAPPENS, because the rung is counted off `layers` and not
// off `art`: what was designed is two pictures whether they are painted in CSS today or in a PNG
// next month. Counting the files instead would make every theme in this directory free.
//
// DEPTH IS SPEED, NOT HAZE. A vacuum has no air to grey a distance out, so the three star layers
// are told apart by how fast they drift (140s, 213s and 320s across the top band) and by how
// bright they are. One circulation carries all nine: the top edge runs left, the left edge runs
// down, the right edge runs up.
//
// AND THE CURSOR GETS PARALLAX RATHER THAN A STIR. Nothing out here is blown about, so when the
// pointer comes within 36px of an edge the near layer slides 4.5px, the middle 2px and the far
// 1px, and all three come back. The drawing lives on the ::before and the nudge on the piece, so
// the two transforms compose; one element can only hold one of them, and the endless drift would
// snap (measured for the forest, 2026-12-02).
//
// THE MASCOT KEEPS ITS OWN CLOTHES. The retired grade had a glass helmet on the idle crab and it
// is gone, on the reading that settled the forest's leaf badge on 2026-11-28: the mascot is the
// reader's picture and a theme does not dress it. `layers` lost `badge` with it.
//
// The figures in here were measured in Chrome on a 351px sidebar. Section 5 of
// docs/panel-themes/spec.md holds the safe area the frame is masked to and the brightness ceiling
// the floor keeps over the stat row. The sheet this was chosen from is
// docs/panel-themes/live/space.html, and the sky that was chosen is the one it calls B.
'use strict';

module.exports = {
  id: 'space',
  name: 'Deep Field',
  order: 40,
  layers: ['frame', 'floor', 'motes'],
  art: {},
  accent: '#a78bfa',
  accentHi: '#cbb8fd',

  css: `
body[data-theme="space"]{
  --shell:#070914;--card:#10132c;--inner:#10132c;--track:#262c54;
  --text:#e9eaf8;--muted:#9ea3c6;--border:#222747;--iborder:#222747;
  --accent:#a78bfa;--accent-hi:#cbb8fd;
  --bartrack:rgba(0,0,0,.52);--ringtrack:rgba(0,0,0,.46);
  --tabsbg:rgba(0,0,0,.34);--tabon:var(--accent);--tabonink:#0d0d0f;
  --statsbg:transparent;--tilebg:transparent;
  --glow:0 0 0 1px #2a2f5e,0 0 24px -4px rgba(167,139,250,.38);
  /* FOUR VALUES THE DRAWING USES. All four are pulled off the palette above and not one of them
     is a new colour */
  --sp-far:#6a73a8;--sp-mid:#aab3e2;--sp-lit:#eef0ff;--sp-soil:#3b4070;
  /* THE CRAB STANDS ON REGOLITH. The forest puts 15px here and this puts 3, and the reason is not
     only that it is other ground: THE TWO NUMBERS MEASURE DIFFERENT THINGS. On top of this
     margin-bottom the card's own padding-bottom of 14px stacks, and on top of that stacks the
     transparent margin inside the picture itself: mascot-idle.png is 160x90 with ink on rows
     y21..68, so contained in an 88x74 box at 0.55 scale THERE ARE 11.55px OF EMPTY PIXELS UNDER
     THE INK (read off the alpha in Chrome, and the mockup draws the product's own file).
        ink bottom  = 14 + 3 + 11.55 = 28.55px above the card floor
        ground ink  = 34 - 5 (mean surface inside the tile) = 29px
     So the feet land 0.45px under the surface line. IT STANDS ON THE GROUND RATHER THAN IN IT:
     grass swallows a foot, rock does not, and 5px of burial here reads as a missing ankle.
     The forest's 15px was measured to the bottom of the box, so its ink in fact floats 6.5px over
     the grass. That is not this theme's to fix, and fixing it means looking at both at once. */
  --mascot-drop:auto;--mascot-foot:3px;
  /* ASK DECEMBER FOR LESS SNOW. Twenty things are already adrift on this screen */
  --sn-busy:1;
  /* A DARK RAMP ARRIVES AS STAIRS WITHOUT A DITHER. The forest's 32x32 zero-mean noise tile,
     unchanged, 671 bytes. It has to lie on top of the ramp, so it is THE FIRST LAYER in the stack */
  --sp-dither:url("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAQAAADZc7J/AAACZklEQVR42lVVCXLEMAgT8P83u0aHs20nycY2IIQgOA3caw5OnT51f819zl2d3UOj7n32ec/c//3b+z0zd08LPHDNvNFye9+GV/kUHZziT+5eq8OIqJhi4ysCeATH1z1Ti5BI9n0ti57kl/CVglyWI27M5tsY455ehHYwiUHgG3fdbEoy2/vuFJalRnAN01jqaMZXQgONhrkXguV7bjLEIj6UvVnls0gfftDsvXicWBi5XY2jJMQzC+gVeJX4yLeMSuVl/FYU8r4xGB0I++16dIimJprJ9K6CCS+4gY4l2hy5G6c1jFY8Za0wJK+hARLNFYcAH2UOlzjoyNJRTZjCvmwixCLuU3fIVPUY310pUADUl2OLZQuX8FWsiDo1MT88aQKV/bpRrAf/pOojQZGNUfZkwgfkzXkKGlke9agUeKKJr+Gg6GXA9m01mP1/SH4wOpgLFTlLk3JK9SG0yfhjRuxMJNuKrs5wDbziusDtFLk7afE6aWhFTHfgyYWytvKiVs8Lja9P70dlVbN2EjqVBH06pLZ6wDPpUGPO3S2Fb4BxGkEz9M0K9hzKjfLmAdyLRPKZCtm4W9m9UiIQtt15T/0pVr1BVm6uN51HHfAGZwhU0UwohVOhVU6s3kyfnzGlMo4EbWll9E2+DhptyE0AoU8L0C+JN9RoIp7kGFaG1Z4PhoSqJp+vzV41pFV9dpSIB3cGaqAqCbgOo4nsb1S4yvA96T/DZ41HsymTwXT2a3mnA41V1tlEcjKnVftHj57aEtxRkJL3Vm95OsqJWfC+Gj2dIF7G34lAJah5xv1Ga3hIB3bWRP4ftkkO4dEhKSoAAAAASUVORK5CYII=");
  /* THE SKY IS TWO SVG TILES AND IT IS UNDER THE DARK RAMPS, which is the whole of why the stars
     used to read as a grid. Three repeating radial-gradients drew it before: one dot per tile,
     every dot identical, and -- because the first background layer in CSS is the TOPMOST -- the
     three sat over all four of the ramps below. Measured on a 351px sidebar, rows 11, 17, 24 and
     32 came out at 0.7785 luminance against a 0.0050 sky, which is 15.1:1 and more contrast than
     body text is asked for; row 32 is in the middle of the bottom ramp and did not drop a digit.
     So the tiles go UNDER the ramps, and the field itself is clustered rather than periodic
     (docs/panel-themes/live/space-sky.py, scene_field).
     TWO TILES BECAUSE A REPEAT IS READ OFF THE BRIGHT STARS. 330x480 alone, rendered 2000px tall,
     showed its left-hand cluster again at y~530, 1010 and 1490. The bright depth therefore has a
     tile of its own at 1120px, longer than almost any sidebar, and the composite period is
     lcm(480,1120) = 3360px. Both are 330 wide and CENTRED (50% 0), so a sidebar of any width cuts
     the same middle out of them. */
  --scene:
    radial-gradient(ellipse 160px 150px at 30px 100px,rgba(104,74,172,.13),transparent 74%) top/100% 300px no-repeat,
    linear-gradient(0deg,rgba(0,0,0,.58) 0,transparent 170px) bottom/100% 170px no-repeat,
    radial-gradient(ellipse 128% 300px at 50% 0,transparent 30%,rgba(0,0,0,.40) 100%) top/100% 300px no-repeat,
    url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='330' height='1120' viewBox='0 0 330 1120'><g fill='%23eef0ff' fill-opacity='.78'><circle cx='89.38' cy='373.63' r='.93'/><circle cx='101.93' cy='731.82' r='1.48'/><circle cx='124.3' cy='472.43' r='.92'/><circle cx='185.18' cy='278.61' r='1.13'/><circle cx='78.79' cy='726.33' r='1.26'/><circle cx='295.03' cy='970.99' r='.93'/><circle cx='209.9' cy='868.6' r='1'/><circle cx='173.97' cy='212.5' r='1.04'/><circle cx='247.53' cy='707.75' r='1.31'/><circle cx='315.65' cy='1014.45' r='1.4'/><circle cx='327.22' cy='565.29' r='1.25'/><circle cx='166.94' cy='295.33' r='1.15'/><circle cx='104.45' cy='75.57' r='1.2'/><circle cx='202.08' cy='687.02' r='1.35'/><circle cx='87.97' cy='536.05' r='.91'/><circle cx='179.78' cy='525.27' r='1.39'/><circle cx='140.17' cy='387.57' r='1.23'/><circle cx='275.61' cy='354.23' r='.96'/></g><g fill='%23eef0ff' fill-opacity='.92'><circle cx='299.96' cy='470.17' r='.92'/><circle cx='66.84' cy='501.1' r='.85'/><circle cx='239.25' cy='574.28' r='1.22'/><circle cx='52.38' cy='288.17' r='1.21'/><circle cx='193.67' cy='521.93' r='1.22'/><circle cx='281.33' cy='337.6' r='1.22'/><circle cx='68.94' cy='661' r='1.19'/><circle cx='194.73' cy='847.2' r='1.31'/><circle cx='137.97' cy='742.87' r='1.15'/><circle cx='190.92' cy='842.85' r='1.2'/><circle cx='2.44' cy='181.53' r='1.41'/><circle cx='297.22' cy='700.66' r='1.19'/><circle cx='138.57' cy='525.7' r='1'/><circle cx='95.06' cy='1100.51' r='1.14'/><circle cx='189.6' cy='327.64' r='1.27'/><circle cx='199.45' cy='104.14' r='1.22'/><circle cx='156.09' cy='923.95' r='1.49'/><circle cx='44.97' cy='234.63' r='.9'/><circle cx='322.73' cy='849.1' r='.91'/><circle cx='127.61' cy='442.95' r='1.46'/></g><g fill='%23eef0ff' fill-opacity='1'><circle cx='138.25' cy='468.67' r='1.38'/><circle cx='237.85' cy='551.45' r='.92'/><circle cx='13.36' cy='857.05' r='1.32'/><circle cx='286' cy='461.78' r='1.18'/><circle cx='225.14' cy='262.23' r='1.34'/><circle cx='273.32' cy='379.47' r='1.28'/><circle cx='183.96' cy='556.36' r='1.45'/><circle cx='46.19' cy='401.95' r='1.07'/><circle cx='55.18' cy='648.76' r='1.23'/><circle cx='281.62' cy='375.65' r='.91'/><circle cx='317.25' cy='614.5' r='1.28'/><circle cx='196.68' cy='655.4' r='1'/><circle cx='188.74' cy='817.02' r='1.26'/><circle cx='164.81' cy='808.52' r='1.1'/></g><g fill='%23eef0ff' fill-opacity='.5'><path d='M138.25,464.69 L138.55,468.67 L138.25,472.66 L137.95,468.67 Z M134.26,468.67 L138.25,468.37 L142.23,468.67 L138.25,468.97 Z'/><path d='M239.25,570.47 L239.55,574.28 L239.25,578.1 L238.95,574.28 Z M235.44,574.28 L239.25,573.98 L243.07,574.28 L239.25,574.58 Z'/><path d='M52.38,284.36 L52.68,288.17 L52.38,291.98 L52.08,288.17 Z M48.57,288.17 L52.38,287.87 L56.2,288.17 L52.38,288.47 Z'/><path d='M193.67,518.11 L193.97,521.93 L193.67,525.75 L193.37,521.93 Z M189.85,521.93 L193.67,521.63 L197.5,521.93 L193.67,522.23 Z'/><path d='M101.93,727.73 L102.23,731.82 L101.93,735.9 L101.63,731.82 Z M97.85,731.82 L101.93,731.52 L106.01,731.82 L101.93,732.12 Z'/></g></svg>") 50% 0/330px 1120px repeat,
    url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='330' height='480' viewBox='0 0 330 480'><g fill='%236a73a8' fill-opacity='.34'><circle cx='160.75' cy='345.89' r='.51'/><circle cx='254.19' cy='384.47' r='.46'/><circle cx='100.6' cy='154.27' r='.44'/><circle cx='322.86' cy='35.23' r='.5'/><circle cx='210.59' cy='329.45' r='.6'/><circle cx='15.06' cy='344.3' r='.43'/><circle cx='120.47' cy='333.61' r='.37'/><circle cx='135.48' cy='14.24' r='.45'/><circle cx='56.2' cy='296.67' r='.55'/><circle cx='307.17' cy='318.58' r='.52'/><circle cx='238.27' cy='303.79' r='.38'/><circle cx='50.08' cy='453.78' r='.45'/><circle cx='107.97' cy='8.38' r='.34'/><circle cx='93.35' cy='316.46' r='.44'/><circle cx='274.74' cy='280.5' r='.37'/><circle cx='123.02' cy='216.07' r='.46'/><circle cx='278.06' cy='133.97' r='.33'/><circle cx='138.35' cy='402.84' r='.38'/><circle cx='37.98' cy='294.82' r='.51'/><circle cx='134.73' cy='357.89' r='.33'/><circle cx='81.08' cy='329.27' r='.48'/><circle cx='148.5' cy='345.57' r='.62'/><circle cx='215.62' cy='342.79' r='.46'/><circle cx='230.83' cy='137.54' r='.45'/><circle cx='105.31' cy='327.8' r='.41'/><circle cx='71.5' cy='249.36' r='.58'/><circle cx='29.42' cy='93.11' r='.38'/><circle cx='244.13' cy='295.83' r='.42'/><circle cx='174.89' cy='308.95' r='.44'/><circle cx='277.57' cy='443.08' r='.47'/><circle cx='241.95' cy='398.68' r='.5'/><circle cx='70.7' cy='135.98' r='.62'/><circle cx='314.26' cy='336.96' r='.38'/><circle cx='132.5' cy='233.03' r='.34'/><circle cx='229.9' cy='309.49' r='.54'/><circle cx='303.44' cy='8.2' r='.41'/><circle cx='131.18' cy='262.16' r='.49'/><circle cx='232.19' cy='409.75' r='.42'/><circle cx='72.99' cy='199.46' r='.5'/><circle cx='195.66' cy='373.07' r='.32'/><circle cx='195.72' cy='381.44' r='.42'/><circle cx='211.16' cy='162.12' r='.44'/><circle cx='6.67' cy='201.31' r='.39'/><circle cx='1.12' cy='248.45' r='.5'/><circle cx='162.32' cy='295.68' r='.54'/><circle cx='295.21' cy='385.37' r='.6'/><circle cx='106.93' cy='41.22' r='.37'/><circle cx='76.98' cy='408.32' r='.51'/><circle cx='296.22' cy='60.08' r='.6'/><circle cx='222.72' cy='69.57' r='.47'/><circle cx='225.42' cy='341.73' r='.43'/><circle cx='77.12' cy='56.57' r='.55'/><circle cx='265.77' cy='325.16' r='.6'/><circle cx='307.76' cy='343.28' r='.34'/><circle cx='225.85' cy='405.25' r='.53'/><circle cx='164.98' cy='375.74' r='.52'/></g><g fill='%236a73a8' fill-opacity='.46'><circle cx='152.4' cy='357.81' r='.52'/><circle cx='83.12' cy='386.42' r='.61'/><circle cx='90.24' cy='352.36' r='.56'/><circle cx='31.76' cy='313.03' r='.32'/><circle cx='138.42' cy='336.66' r='.55'/><circle cx='70.95' cy='306.5' r='.48'/><circle cx='100.31' cy='42.41' r='.33'/><circle cx='207.85' cy='345.35' r='.43'/><circle cx='321.68' cy='176.63' r='.41'/><circle cx='254.81' cy='345.79' r='.34'/><circle cx='275.74' cy='332.84' r='.55'/><circle cx='245.38' cy='345.4' r='.5'/><circle cx='143.93' cy='312.12' r='.56'/><circle cx='10.36' cy='383.52' r='.44'/><circle cx='287.39' cy='397.06' r='.5'/><circle cx='126' cy='389.32' r='.34'/><circle cx='110.09' cy='138.57' r='.52'/><circle cx='219.25' cy='105.95' r='.45'/><circle cx='47.08' cy='158.18' r='.61'/><circle cx='171.96' cy='318.77' r='.61'/><circle cx='319.61' cy='279.33' r='.52'/><circle cx='52.14' cy='250.01' r='.51'/><circle cx='39.89' cy='249.12' r='.34'/><circle cx='160.66' cy='385.05' r='.43'/><circle cx='105.11' cy='388.04' r='.48'/><circle cx='190.94' cy='164.95' r='.54'/><circle cx='313.12' cy='88.94' r='.33'/><circle cx='241.89' cy='42.22' r='.57'/><circle cx='121.54' cy='88.35' r='.34'/><circle cx='50.92' cy='409.19' r='.59'/><circle cx='264.37' cy='358.42' r='.48'/><circle cx='292.34' cy='157.6' r='.41'/><circle cx='157.43' cy='273.18' r='.38'/><circle cx='182.72' cy='297.25' r='.57'/><circle cx='79.57' cy='249.17' r='.58'/><circle cx='81.88' cy='330.11' r='.48'/><circle cx='233.29' cy='83.48' r='.62'/><circle cx='224.27' cy='414.76' r='.34'/><circle cx='209.37' cy='190.15' r='.36'/><circle cx='182.64' cy='41.4' r='.54'/><circle cx='102.76' cy='462.29' r='.4'/><circle cx='150.46' cy='309.86' r='.45'/><circle cx='294.56' cy='332.1' r='.41'/><circle cx='130.49' cy='221.77' r='.45'/><circle cx='99.7' cy='360.27' r='.55'/><circle cx='101.75' cy='70.95' r='.41'/><circle cx='49.69' cy='338.23' r='.51'/><circle cx='230.11' cy='120.83' r='.55'/><circle cx='58.94' cy='393.6' r='.49'/><circle cx='166.32' cy='307.38' r='.48'/><circle cx='133.61' cy='252.29' r='.48'/></g><g fill='%236a73a8' fill-opacity='.58'><circle cx='318.55' cy='419.43' r='.36'/><circle cx='171.1' cy='383.23' r='.41'/><circle cx='200.42' cy='169.56' r='.37'/><circle cx='2.13' cy='346.6' r='.42'/><circle cx='203.5' cy='339.29' r='.42'/><circle cx='46.17' cy='453.08' r='.54'/><circle cx='45.34' cy='411.5' r='.6'/><circle cx='258.81' cy='383.14' r='.38'/><circle cx='56.44' cy='391.09' r='.52'/><circle cx='309.56' cy='274.52' r='.53'/><circle cx='78.89' cy='241.1' r='.55'/><circle cx='302.95' cy='331.14' r='.51'/><circle cx='50.62' cy='170.79' r='.61'/><circle cx='284.15' cy='194.1' r='.59'/><circle cx='188.31' cy='467.47' r='.54'/><circle cx='91.31' cy='30.76' r='.52'/><circle cx='129.5' cy='240.48' r='.51'/><circle cx='73.54' cy='265.6' r='.53'/><circle cx='280.55' cy='444.61' r='.59'/><circle cx='109.45' cy='394.42' r='.34'/><circle cx='179.13' cy='338.63' r='.32'/><circle cx='218.98' cy='253.99' r='.33'/><circle cx='81.23' cy='8.88' r='.58'/><circle cx='244.73' cy='270.81' r='.54'/><circle cx='169.54' cy='57.33' r='.44'/><circle cx='326.12' cy='276.13' r='.5'/><circle cx='319.73' cy='162.47' r='.49'/><circle cx='260.69' cy='227.01' r='.58'/><circle cx='282.88' cy='141.98' r='.33'/><circle cx='9.01' cy='392.25' r='.43'/><circle cx='102.89' cy='199.73' r='.47'/><circle cx='142.13' cy='313.5' r='.5'/><circle cx='184.88' cy='332.45' r='.39'/><circle cx='141.06' cy='264.4' r='.38'/><circle cx='25.9' cy='241.83' r='.33'/><circle cx='231.46' cy='296.23' r='.47'/><circle cx='128.9' cy='4.51' r='.4'/><circle cx='98.14' cy='294.74' r='.54'/><circle cx='328.28' cy='458.01' r='.54'/><circle cx='72.65' cy='272.82' r='.39'/><circle cx='112.1' cy='363.33' r='.48'/><circle cx='245.32' cy='268.97' r='.55'/><circle cx='282.66' cy='333.8' r='.54'/></g><g fill='%23aab3e2' fill-opacity='.55'><circle cx='34.92' cy='257.66' r='.65'/><circle cx='273.77' cy='75.87' r='.67'/><circle cx='14.55' cy='413.5' r='.8'/><circle cx='95.77' cy='368.51' r='.93'/><circle cx='329.3' cy='173.71' r='.72'/><circle cx='-.7' cy='173.71' r='.72'/><circle cx='164.19' cy='3.75' r='.78'/><circle cx='17.04' cy='209.01' r='.92'/><circle cx='65.89' cy='423.56' r='.58'/><circle cx='321.11' cy='135.07' r='.67'/><circle cx='41.93' cy='12.05' r='.88'/><circle cx='70.74' cy='94.21' r='.65'/><circle cx='30.74' cy='297.32' r='.55'/><circle cx='18.5' cy='452.18' r='.89'/><circle cx='230.9' cy='460.6' r='.66'/><circle cx='148.39' cy='38.93' r='.62'/><circle cx='86.41' cy='82.56' r='.7'/><circle cx='148.42' cy='35.46' r='.73'/><circle cx='271.23' cy='338.31' r='.94'/><circle cx='217.73' cy='30.9' r='.56'/><circle cx='301.79' cy='176.2' r='.92'/></g><g fill='%23aab3e2' fill-opacity='.7'><circle cx='301.47' cy='92.61' r='.56'/><circle cx='206.56' cy='196.14' r='.71'/><circle cx='43.16' cy='135.71' r='.69'/><circle cx='118.21' cy='468.4' r='.87'/><circle cx='218.73' cy='253.89' r='.76'/><circle cx='20.35' cy='478.19' r='.88'/><circle cx='130.93' cy='181.71' r='.61'/><circle cx='132.12' cy='215.47' r='.89'/><circle cx='175.31' cy='120.54' r='.94'/><circle cx='67.6' cy='106.14' r='.77'/><circle cx='296.62' cy='83.73' r='.74'/><circle cx='241.08' cy='225.3' r='.83'/><circle cx='13.46' cy='163.67' r='.55'/><circle cx='46.95' cy='369.72' r='.87'/><circle cx='58.8' cy='447.82' r='.63'/><circle cx='202.35' cy='151.19' r='.64'/><circle cx='121.7' cy='39.45' r='.58'/><circle cx='298.7' cy='223.13' r='.75'/><circle cx='304.9' cy='55.88' r='.73'/><circle cx='253.14' cy='80.83' r='.57'/><circle cx='114.16' cy='162.62' r='.93'/><circle cx='152.71' cy='39.83' r='.65'/><circle cx='103.26' cy='9.73' r='.85'/><circle cx='299.47' cy='47.7' r='.8'/><circle cx='209.8' cy='470.51' r='.69'/></g><g fill='%23aab3e2' fill-opacity='.86'><circle cx='305.8' cy='33.46' r='.63'/><circle cx='65.28' cy='51.92' r='.81'/><circle cx='192.24' cy='65.79' r='.84'/><circle cx='216.09' cy='28.21' r='.61'/><circle cx='101.56' cy='79.35' r='.8'/><circle cx='83.07' cy='313.28' r='.57'/><circle cx='15.1' cy='54.25' r='.76'/><circle cx='236.5' cy='171.89' r='.76'/><circle cx='278.67' cy='124.56' r='.8'/><circle cx='53.49' cy='67.11' r='.78'/><circle cx='70.69' cy='139.94' r='.87'/><circle cx='248.56' cy='255.08' r='.75'/><circle cx='267.13' cy='129.31' r='.7'/><circle cx='183.16' cy='197.55' r='.7'/><circle cx='289.54' cy='141.79' r='.64'/></g></svg>") 50% 0/330px 480px repeat,
    linear-gradient(180deg,rgba(6,8,20,.5) 0,rgba(4,5,14,.2) 48%,rgba(6,8,20,.5) 100%) 0 0/100% 210px repeat-y;
}
/* THE QUIET CLAUDE IS THE FLOATING ONE SINCE 1.53.1, and --mascot-foot above was measured to the
   small one's feet. mascot-float.png is 493x457 with ink on rows y182..443, so contained in the
   88x74 box at 0.1619 scale there are 2.10px of empty pixels under the ink, not 11.55: the same 3px
   foot would sink it 9.45px into the regolith. It is lifted by exactly that difference, so its
   lowest ink lands where the small one's feet did, 0.45px under the surface line. A TRANSFORM AND
   NOT THE MARGIN: the scene flips between drawings all day, and a margin that changed with it
   would move the card's layout on every flip, where a transform moves only the picture (and the
   burn-rate bubble with it, which sits in the same box). The other states were never measured
   against this ground and are not here either */
body.tab-usage[data-theme="space"] .mascot-wrap[data-state="float"]{transform:translateY(-9.45px);}
/* 2 THE SCENE. One child, and it is the milky lane drifting very slowly. The second child is left
   unpainted on purpose: this is the sky with the clouds taken out, so there is no nebula to breathe */
body[data-theme="space"] .th-scene > i:nth-child(1){
  left:-90px;top:30px;width:440px;height:160px;opacity:.5;transform:rotate(-27deg);
  background:linear-gradient(176deg,transparent 0,rgba(150,160,230,.045) 26%,rgba(190,174,255,.105) 50%,rgba(122,152,232,.05) 72%,transparent 100%);
  animation:th-space-lane 190s ease-in-out infinite alternate}
@keyframes th-space-lane{
  from{transform:rotate(-27deg) translate(-13px,0);opacity:.72}
  to{transform:rotate(-27deg) translate(15px,7px);opacity:1}}

/* 2b A CREW CRAB SWIMS PAST, and the empty second child is where it goes: the comment above
   says that slot was left unpainted on purpose, and a spacewalk is the one thing a sky with no
   nebula in it still had room for. USAGE TAB ONLY, because the band it crosses is composed against
   this screen's mascot (see the short-panel rule at the end of this section).
   ONE CRAB, AND THE STRUCTURE SAYS SO: html.js gives the scene two children and the lane has the
   first, so there is nowhere for a second swimmer to stand. The frame's twenty-four are no use --
   that layer is masked to three bands and a 43x40 crab does not fit through any of them.
   THE SHEETS COME FROM THE ROSTER'S FREE DEAL, as --crew-1..6 (webview.js, CREW_VARS). Nothing in
   here names a drawing, and the two patterned astronauts are on the shop's third shelf, so the one
   thing this could get wrong -- advertising a drawing somebody has to buy -- it cannot reach.
   A host that sends no such property draws nothing at all: the declaration is invalid and the
   piece stays the 0x0 box it was given.
   NINE MINUTES FOR A COLOUR TO COME BACK. 30s across, 60s of empty sky, six colours: 540s a lap,
   and the sky is empty for two thirds of it. A crab on screen two thirds of the time would be a
   second moving thing beside the mascot on a panel of readings.
   IT LEAVES BY BEING CLIPPED AND NOT BY FADING. .th-scene carries overflow:hidden and the card's
   own 15px radius (styles.js), and the card has a 1px rim light, so the edge reads as a window
   frame; a crab dissolving in clear sky reads as a bug. The two 0.01% opacity stops (54ms each)
   are spent outside the card, where the path starts at -14vw and ends past 114vw or above -12vh.
   AND IT NEVER GOES OUT OF THE BOTTOM, because the regolith is down there. Left, right and up.
   THE WALK CLOCK IS THE ROSTER'S OWN: 143ms a frame x 4 = .572s (sprites.js, walkFrames 4 on a
   256x64 sheet of 64px cells). The ink sits at +10 +24 inside each cell and measures 43x40, which
   is where the two background-position values come from. */
body.tab-usage[data-theme="space"] .th-scene > i:nth-child(2){
  left:0;top:0;width:43px;height:40px;opacity:0;z-index:2;
  background-repeat:no-repeat;background-size:256px 64px;image-rendering:pixelated;
  animation:th-space-swimfr .572s steps(4) infinite,
    th-space-swimgo 540s linear infinite,
    th-space-swimhue 540s linear infinite}
@keyframes th-space-swimfr{from{background-position:-10px -24px}to{background-position:-266px -24px}}
/* SIX WAYPOINTS AND A TUMBLE, not a straight line: there is nothing to swim against out here, so
   the path wanders in y and the body turns +-10 degrees. Every stop is in vw and vh, so the path
   is the same shape at 170px and at 600px */
@keyframes th-space-swimgo{
  0%{opacity:1;transform:translate(calc(-14vw - 21.5px),calc(70vh - 20px))rotate(0deg)}
  1.1111%{transform:translate(calc(14vw - 21.5px),calc(58vh - 20px))rotate(-8deg)}
  2.2222%{transform:translate(calc(38vw - 21.5px),calc(64vh - 20px))rotate(6deg)}
  3.3333%{transform:translate(calc(62vw - 21.5px),calc(46vh - 20px))rotate(-9deg)}
  4.4444%{transform:translate(calc(88vw - 21.5px),calc(52vh - 20px))rotate(5deg)}
  5.5556%{opacity:1;transform:translate(calc(114vw - 21.5px),calc(38vh - 20px))rotate(-7deg)}
  5.5656%{opacity:0}
  16.6567%{opacity:0}
  16.6667%{opacity:1;transform:translate(calc(114vw - 21.5px),calc(22vh - 20px))rotate(7deg)}
  17.7778%{transform:translate(calc(86vw - 21.5px),calc(32vh - 20px))rotate(-6deg)}
  18.8889%{transform:translate(calc(62vw - 21.5px),calc(26vh - 20px))rotate(9deg)}
  20%{transform:translate(calc(38vw - 21.5px),calc(42vh - 20px))rotate(-5deg)}
  21.1111%{transform:translate(calc(12vw - 21.5px),calc(36vh - 20px))rotate(8deg)}
  22.2222%{opacity:1;transform:translate(calc(-14vw - 21.5px),calc(54vh - 20px))rotate(-6deg)}
  22.2322%{opacity:0}
  33.3233%{opacity:0}
  33.3333%{opacity:1;transform:translate(calc(-14vw - 21.5px),calc(26vh - 20px))rotate(-6deg)}
  34.4444%{transform:translate(calc(12vw - 21.5px),calc(38vh - 20px))rotate(8deg)}
  35.5556%{transform:translate(calc(40vw - 21.5px),calc(30vh - 20px))rotate(-9deg)}
  36.6667%{transform:translate(calc(66vw - 21.5px),calc(48vh - 20px))rotate(6deg)}
  37.7778%{transform:translate(calc(90vw - 21.5px),calc(42vh - 20px))rotate(-8deg)}
  38.8889%{opacity:1;transform:translate(calc(114vw - 21.5px),calc(62vh - 20px))rotate(5deg)}
  38.8989%{opacity:0}
  49.99%{opacity:0}
  50%{opacity:1;transform:translate(calc(34vw - 21.5px),calc(-12vh - 20px))rotate(4deg)}
  51.1111%{transform:translate(calc(46vw - 21.5px),calc(8vh - 20px))rotate(-7deg)}
  52.2222%{transform:translate(calc(62vw - 21.5px),calc(4vh - 20px))rotate(9deg)}
  53.3333%{transform:translate(calc(78vw - 21.5px),calc(26vh - 20px))rotate(-5deg)}
  54.4444%{transform:translate(calc(96vw - 21.5px),calc(20vh - 20px))rotate(7deg)}
  55.5556%{opacity:1;transform:translate(calc(114vw - 21.5px),calc(42vh - 20px))rotate(-6deg)}
  55.5656%{opacity:0}
  66.6567%{opacity:0}
  66.6667%{opacity:1;transform:translate(calc(114vw - 21.5px),calc(64vh - 20px))rotate(-5deg)}
  67.7778%{transform:translate(calc(88vw - 21.5px),calc(52vh - 20px))rotate(8deg)}
  68.8889%{transform:translate(calc(64vw - 21.5px),calc(58vh - 20px))rotate(-9deg)}
  70%{transform:translate(calc(40vw - 21.5px),calc(42vh - 20px))rotate(6deg)}
  71.1111%{transform:translate(calc(14vw - 21.5px),calc(48vh - 20px))rotate(-7deg)}
  72.2222%{opacity:1;transform:translate(calc(-14vw - 21.5px),calc(34vh - 20px))rotate(5deg)}
  72.2322%{opacity:0}
  83.3233%{opacity:0}
  83.3333%{opacity:1;transform:translate(calc(-14vw - 21.5px),calc(48vh - 20px))rotate(6deg)}
  84.4444%{transform:translate(calc(10vw - 21.5px),calc(36vh - 20px))rotate(-8deg)}
  85.5556%{transform:translate(calc(28vw - 21.5px),calc(40vh - 20px))rotate(7deg)}
  86.6667%{transform:translate(calc(42vw - 21.5px),calc(18vh - 20px))rotate(-6deg)}
  87.7778%{transform:translate(calc(50vw - 21.5px),calc(10vh - 20px))rotate(9deg)}
  88.8889%{opacity:1;transform:translate(calc(52vw - 21.5px),calc(-12vh - 20px))rotate(-4deg)}
  88.8989%{opacity:0}
  100%{opacity:0;transform:translate(calc(-14vw - 21.5px),calc(70vh - 20px))rotate(0deg)}}
@keyframes th-space-swimhue{
  0%,5.5556%{background-image:var(--crew-1)}
  14.6667%,22.2222%{background-image:var(--crew-2)}
  31.3333%,38.8889%{background-image:var(--crew-3)}
  48%,55.5556%{background-image:var(--crew-4)}
  64.6667%,72.2222%{background-image:var(--crew-5)}
  81.3333%,88.8889%{background-image:var(--crew-6)}
  100%{background-image:var(--crew-1)}}
/* A SHORT PANEL HAS NO ROOM FOR IT. The band bottoms out at 70vh, and the mascot's ink starts
   28.55px above the card's floor and stands about 41px tall (the figure the regolith was composed
   against, at the top of this file). At 700px that leaves 90px of clear sky; at 420px the lowest
   point of the swim is 342px and the mascot's head is at 340, so the crab lands on it. It comes
   off rather than being re-pathed: a band that clears a 420px panel is 20px of sky at 700px */
@media (max-height:520px){
  body.tab-usage[data-theme="space"] .th-scene > i:nth-child(2){display:none}
}

/* 3a THE WINDOW THIS FRAME PAINTS THROUGH. Three bands, and they override the shell's four
   strips. There is no bottom band because the bottom is where the regolith stands: a strip of sky
   down there puts stars under the ground */
body[data-theme="space"] .th-frame{
  -webkit-mask:linear-gradient(#000,#000) left 0 top 0/100% 40px no-repeat,
    linear-gradient(#000,#000) left 0 top 0/23px calc(100% - 10px) no-repeat,
    linear-gradient(#000,#000) right 0 top 0/23px calc(100% - 10px) no-repeat;
  mask:linear-gradient(#000,#000) left 0 top 0/100% 40px no-repeat,
    linear-gradient(#000,#000) left 0 top 0/23px calc(100% - 10px) no-repeat,
    linear-gradient(#000,#000) right 0 top 0/23px calc(100% - 10px) no-repeat}
/* AND THE PIECE ITSELF CLIPS ITS OVERFLOWING ::before (3b). The drawing is on the ::before and
   the piece answers nothing but the cursor: the two transforms have to compose, or the endless
   drift snaps every time the pointer arrives */
body[data-theme="space"] .th-frame > i{overflow:hidden}
body[data-theme="space"] .th-frame > i::before{
  content:"";position:absolute;background-repeat:no-repeat}
/* 1 CRESCENT MOON, top left, 72x40. This one may be painted opaque: there is no glyph anywhere
   in y0..40 of the top edge */
body[data-theme="space"] .th-frame > i:nth-child(1){left:0;top:0;width:72px;height:40px;z-index:3}
body[data-theme="space"] .th-frame > i:nth-child(1)::before{
  inset:0;background:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='72' height='40' viewBox='0 0 72 40'><circle cx='21' cy='19' r='13.4' fill='%231b2045' fill-opacity='.9'/><circle cx='21' cy='19' r='13' fill='%238f97c4'/><g fill='%237a82ad' fill-opacity='.55'><ellipse cx='17.5' cy='14' rx='4.2' ry='3'/><ellipse cx='14.4' cy='22.6' rx='3.1' ry='2.2'/><ellipse cx='20.6' cy='25.4' rx='2.3' ry='1.5'/></g><g fill='%23b6bde0' fill-opacity='.5'><circle cx='12.6' cy='17.4' r='1.5'/><circle cx='16.2' cy='27' r='1.1'/><circle cx='11.1' cy='12.1' r='.9'/></g><circle cx='26.6' cy='14.6' r='12.2' fill='%2310132c'/><circle cx='52' cy='30.5' r='1.5' fill='%23cbd0f2' fill-opacity='.9'/><circle cx='52' cy='30.5' r='3.4' fill='%23aab3e2' fill-opacity='.14'/></svg>") 0 0/72px 40px no-repeat,
    radial-gradient(ellipse 34px 26px at 21px 19px,rgba(150,160,220,.14),transparent 72%)}
/* 2 RINGED PLANET, top right, 72x40. The one object on this panel a reader actually looks AT */
body[data-theme="space"] .th-frame > i:nth-child(2){right:0;top:0;width:72px;height:40px;z-index:3}
body[data-theme="space"] .th-frame > i:nth-child(2)::before{
  inset:0;background:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='72' height='40' viewBox='0 0 72 40'><path d='M21.89,27.34 A23,7 -16 0 1 66.11,14.66' fill='none' stroke='%239d8ed6' stroke-opacity='.5' stroke-width='2.2' stroke-linecap='round'/><path d='M19.24,28.1 A25.76,7.84 -16 0 1 68.76,13.9' fill='none' stroke='%238678c2' stroke-opacity='.34' stroke-width='1.2' stroke-linecap='round'/><circle cx='44' cy='21' r='13' fill='%234d3f8f'/><circle cx='40.4' cy='17.6' r='10.4' fill='%237264bd' fill-opacity='.85'/><circle cx='38.2' cy='15.4' r='6.2' fill='%238f80d6' fill-opacity='.7'/><g fill='%233b2f75' fill-opacity='.55'><ellipse cx='44' cy='25.6' rx='12.2' ry='2.1'/><ellipse cx='44' cy='18.2' rx='12.6' ry='1.3'/></g><circle cx='49.6' cy='26.4' r='11.4' fill='%23241c52' fill-opacity='.62'/><path d='M66.11,14.66 A23,7 -16 0 1 21.89,27.34' fill='none' stroke='%23c6b7ff' stroke-opacity='.82' stroke-width='2.4' stroke-linecap='round'/><path d='M68.76,13.9 A25.76,7.84 -16 0 1 19.24,28.1' fill='none' stroke='%23a695e8' stroke-opacity='.5' stroke-width='1.3' stroke-linecap='round'/><path d='M66.03,16.2 A23,7 -16 0 1 59.13,22.4' fill='none' stroke='%231a1540' stroke-opacity='.72' stroke-width='2.6' stroke-linecap='round'/><path d='M68.4,16.25 A25.76,7.84 -16 0 1 62.18,21.85' fill='none' stroke='%231a1540' stroke-opacity='.55' stroke-width='1.5' stroke-linecap='round'/></svg>") 0 0/72px 40px no-repeat,
    radial-gradient(ellipse 40px 30px at 44px 21px,rgba(150,120,250,.16),transparent 70%)}
/* 3, 4 and 5 THE TOP EDGE AT THREE DEPTHS. They run left. Tile 160x40 */
body[data-theme="space"] .th-frame > i:nth-child(3),
body[data-theme="space"] .th-frame > i:nth-child(4),
body[data-theme="space"] .th-frame > i:nth-child(5){left:72px;right:72px;top:0;height:40px}
body[data-theme="space"] .th-frame > i:nth-child(3)::before,
body[data-theme="space"] .th-frame > i:nth-child(4)::before,
body[data-theme="space"] .th-frame > i:nth-child(5)::before{
  left:0;right:-160px;top:0;bottom:0;background-repeat:repeat-x;background-size:160px 40px}
body[data-theme="space"] .th-frame > i:nth-child(3){z-index:1}
body[data-theme="space"] .th-frame > i:nth-child(3)::before{
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='40' viewBox='0 0 160 40'><g fill='%236a73a8' fill-opacity='.34'><circle cx='48.92' cy='1.64' r='.55'/><circle cx='105.42' cy='18.9' r='.33'/><circle cx='54.33' cy='19.53' r='.57'/><circle cx='31.76' cy='31.88' r='.47'/><circle cx='36.91' cy='28.18' r='.45'/><circle cx='49.53' cy='27.81' r='.51'/><circle cx='11.99' cy='31.46' r='.33'/><circle cx='153.84' cy='20.74' r='.58'/><circle cx='122.52' cy='15.86' r='.59'/><circle cx='115.8' cy='28.05' r='.38'/><circle cx='24.63' cy='18.81' r='.41'/><circle cx='28.09' cy='2.12' r='.41'/><circle cx='90.46' cy='23.45' r='.32'/><circle cx='9.05' cy='8' r='.48'/><circle cx='17.31' cy='29.51' r='.42'/><circle cx='44.52' cy='22.31' r='.45'/><circle cx='62.49' cy='32.93' r='.61'/><circle cx='88.23' cy='28.31' r='.35'/><circle cx='31.46' cy='.56' r='.56'/><circle cx='121.99' cy='11.06' r='.39'/><circle cx='42.05' cy='2.9' r='.53'/><circle cx='36.39' cy='18.98' r='.5'/><circle cx='152.89' cy='29.1' r='.56'/><circle cx='46.85' cy='6.39' r='.33'/><circle cx='65.07' cy='29.49' r='.38'/><circle cx='55.19' cy='11.33' r='.49'/><circle cx='123.86' cy='.35' r='.39'/><circle cx='140.47' cy='35.87' r='.36'/><circle cx='9.35' cy='.33' r='.37'/><circle cx='56.07' cy='20.24' r='.45'/><circle cx='68.1' cy='14.87' r='.62'/><circle cx='71.29' cy='15.79' r='.42'/><circle cx='9.65' cy='28.36' r='.34'/><circle cx='26.6' cy='29.17' r='.5'/><circle cx='30.01' cy='8.88' r='.54'/><circle cx='44.92' cy='21.32' r='.59'/><circle cx='11.84' cy='29.01' r='.38'/><circle cx='148.15' cy='20.97' r='.55'/><circle cx='114.04' cy='26.04' r='.56'/><circle cx='154.36' cy='7.74' r='.49'/><circle cx='28.15' cy='3.65' r='.46'/><circle cx='16.67' cy='25.96' r='.38'/><circle cx='36.27' cy='25.79' r='.53'/><circle cx='48.77' cy='29.77' r='.33'/><circle cx='138.02' cy='39.3' r='.4'/><circle cx='43.12' cy='39.27' r='.51'/><circle cx='145.86' cy='12.33' r='.53'/><circle cx='25.58' cy='22.85' r='.35'/><circle cx='52.11' cy='9.23' r='.34'/></g><g fill='%236a73a8' fill-opacity='.46'><circle cx='28.68' cy='26.65' r='.41'/><circle cx='93.33' cy='35.72' r='.47'/><circle cx='52.46' cy='6.93' r='.6'/><circle cx='58.66' cy='6.58' r='.49'/><circle cx='31.21' cy='2.45' r='.35'/><circle cx='59.75' cy='30.28' r='.52'/><circle cx='45.6' cy='13.25' r='.34'/><circle cx='15.58' cy='18.9' r='.58'/><circle cx='54.68' cy='11.64' r='.6'/><circle cx='55.95' cy='1.48' r='.45'/><circle cx='102.3' cy='24.54' r='.35'/><circle cx='55.74' cy='7.37' r='.49'/><circle cx='69.99' cy='9.73' r='.54'/><circle cx='93.56' cy='11.44' r='.54'/><circle cx='1.11' cy='17.36' r='.36'/><circle cx='29.92' cy='23.77' r='.37'/><circle cx='56.9' cy='1.54' r='.34'/><circle cx='142.42' cy='37.49' r='.6'/><circle cx='5.42' cy='33.83' r='.37'/><circle cx='42.9' cy='34.5' r='.52'/><circle cx='147.54' cy='30.67' r='.57'/><circle cx='56.22' cy='17.15' r='.38'/><circle cx='67.97' cy='25.58' r='.36'/><circle cx='22.06' cy='37.64' r='.53'/><circle cx='5.04' cy='16.42' r='.49'/><circle cx='71.15' cy='.87' r='.33'/><circle cx='73.24' cy='.05' r='.33'/><circle cx='38.48' cy='33.14' r='.34'/><circle cx='50.16' cy='1.22' r='.4'/><circle cx='70.77' cy='25.8' r='.5'/><circle cx='6.82' cy='20.05' r='.61'/><circle cx='45.07' cy='2.08' r='.47'/><circle cx='47.92' cy='10.34' r='.36'/><circle cx='22.08' cy='1.52' r='.5'/><circle cx='106.46' cy='16.98' r='.58'/><circle cx='64.68' cy='34.32' r='.51'/><circle cx='51.93' cy='20.15' r='.38'/><circle cx='78.43' cy='14.74' r='.54'/><circle cx='51.12' cy='31.15' r='.42'/><circle cx='20.52' cy='30.56' r='.61'/><circle cx='139.43' cy='16.29' r='.54'/><circle cx='33.52' cy='35.15' r='.38'/><circle cx='22.71' cy='31.82' r='.36'/><circle cx='43.85' cy='35.1' r='.35'/><circle cx='60.87' cy='17.88' r='.58'/><circle cx='86.2' cy='18.36' r='.43'/><circle cx='121.54' cy='25.55' r='.56'/><circle cx='5.99' cy='15' r='.36'/><circle cx='154.35' cy='12.33' r='.49'/><circle cx='9.07' cy='28.72' r='.5'/><circle cx='116.31' cy='1.88' r='.4'/><circle cx='63.44' cy='14.95' r='.53'/><circle cx='64.09' cy='18.09' r='.61'/><circle cx='15.87' cy='3.15' r='.52'/><circle cx='146.04' cy='21.32' r='.39'/><circle cx='29.52' cy='21.74' r='.56'/><circle cx='50.21' cy='27.86' r='.42'/></g><g fill='%236a73a8' fill-opacity='.58'><circle cx='53.66' cy='18.55' r='.59'/><circle cx='44.06' cy='10.96' r='.45'/><circle cx='130.07' cy='12.05' r='.6'/><circle cx='46.71' cy='14.66' r='.43'/><circle cx='22.98' cy='3.93' r='.48'/><circle cx='77.86' cy='21.63' r='.57'/><circle cx='30.18' cy='27.04' r='.52'/><circle cx='17.65' cy='20.07' r='.48'/><circle cx='56.91' cy='1.4' r='.5'/><circle cx='39.74' cy='11.86' r='.61'/><circle cx='29.65' cy='14.33' r='.44'/><circle cx='52.5' cy='8.24' r='.52'/><circle cx='68.25' cy='7.13' r='.58'/><circle cx='24.37' cy='18.56' r='.47'/><circle cx='102.91' cy='8.87' r='.46'/><circle cx='120.49' cy='32.92' r='.59'/><circle cx='58.71' cy='28.16' r='.54'/><circle cx='71.59' cy='.77' r='.38'/><circle cx='36.68' cy='22.49' r='.48'/><circle cx='36.72' cy='36.52' r='.37'/><circle cx='67.12' cy='13.94' r='.57'/><circle cx='34.97' cy='24.87' r='.38'/><circle cx='48.29' cy='5.15' r='.53'/><circle cx='15.12' cy='22.63' r='.41'/><circle cx='45.08' cy='21.35' r='.54'/><circle cx='47.02' cy='33.86' r='.51'/><circle cx='17.97' cy='3.78' r='.37'/><circle cx='63.45' cy='26.32' r='.38'/><circle cx='40.76' cy='24.6' r='.39'/><circle cx='96.84' cy='11.53' r='.55'/><circle cx='101.77' cy='11.57' r='.49'/><circle cx='71.91' cy='35.85' r='.62'/><circle cx='42.81' cy='19.75' r='.38'/><circle cx='74.43' cy='11.78' r='.51'/><circle cx='18.1' cy='13.44' r='.58'/><circle cx='155.21' cy='36.58' r='.58'/><circle cx='8.28' cy='18.19' r='.49'/><circle cx='57.61' cy='28.23' r='.52'/><circle cx='20.66' cy='15.37' r='.61'/><circle cx='157.58' cy='28.48' r='.34'/><circle cx='99.71' cy='21.14' r='.61'/><circle cx='18.04' cy='9.59' r='.6'/><circle cx='25.05' cy='1.37' r='.6'/><circle cx='16.13' cy='23.66' r='.34'/><circle cx='36.74' cy='19.84' r='.36'/><circle cx='50.3' cy='11.53' r='.45'/><circle cx='113.22' cy='34.04' r='.42'/><circle cx='66.75' cy='20.35' r='.59'/><circle cx='135.63' cy='12.24' r='.58'/><circle cx='24.48' cy='37.74' r='.59'/><circle cx='156.01' cy='2.52' r='.37'/><circle cx='53.02' cy='16.9' r='.33'/><circle cx='50.55' cy='6.52' r='.53'/><circle cx='28.65' cy='39.98' r='.51'/></g></svg>");animation:th-space-driftx 320s linear infinite}
body[data-theme="space"] .th-frame > i:nth-child(4){z-index:2}
body[data-theme="space"] .th-frame > i:nth-child(4)::before{
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='40' viewBox='0 0 160 40'><g fill='%23aab3e2' fill-opacity='.55'><circle cx='142.18' cy='17.48' r='.58'/><circle cx='91.64' cy='.73' r='.89'/><circle cx='148' cy='2.23' r='.59'/><circle cx='20.92' cy='39.82' r='.78'/><circle cx='39.78' cy='19.74' r='.56'/><circle cx='124.31' cy='35.66' r='.56'/><circle cx='37.84' cy='3.73' r='.65'/><circle cx='21.89' cy='15.52' r='.61'/><circle cx='7.69' cy='1.73' r='.64'/><circle cx='69.81' cy='20.08' r='.75'/><circle cx='130.32' cy='4.07' r='.88'/><circle cx='120.93' cy='31.87' r='.6'/><circle cx='126.44' cy='1.71' r='.64'/><circle cx='3.84' cy='.87' r='.72'/><circle cx='148.36' cy='20.49' r='.68'/><circle cx='133.92' cy='1.76' r='.56'/><circle cx='143.83' cy='4.67' r='.62'/><circle cx='114.51' cy='8.43' r='.64'/></g><g fill='%23aab3e2' fill-opacity='.7'><circle cx='115.32' cy='37.5' r='.69'/><circle cx='126.55' cy='.36' r='.91'/><circle cx='152.28' cy='37.38' r='.76'/><circle cx='150.93' cy='18.11' r='.64'/><circle cx='52.27' cy='20.27' r='.95'/><circle cx='120.87' cy='35.11' r='.76'/><circle cx='138.14' cy='15.48' r='.84'/><circle cx='49.48' cy='28.06' r='.89'/><circle cx='31.87' cy='9.62' r='.93'/><circle cx='132.12' cy='7.23' r='.72'/><circle cx='158.28' cy='2.71' r='.77'/><circle cx='96.11' cy='35.97' r='.69'/><circle cx='37.22' cy='6.37' r='.83'/><circle cx='4.71' cy='39.16' r='.66'/><circle cx='2.39' cy='19.21' r='.6'/><circle cx='133.65' cy='13.92' r='.58'/><circle cx='154.68' cy='1.93' r='.6'/></g><g fill='%23aab3e2' fill-opacity='.86'><circle cx='124.45' cy='25.15' r='.66'/><circle cx='133.04' cy='22.75' r='.92'/><circle cx='117.15' cy='12.39' r='.82'/><circle cx='42.29' cy='23.73' r='.88'/><circle cx='61.34' cy='24.03' r='.93'/><circle cx='119.86' cy='22.16' r='.76'/><circle cx='110.38' cy='8.51' r='.62'/><circle cx='151.19' cy='3.24' r='.8'/><circle cx='124.04' cy='37.74' r='.62'/><circle cx='148.45' cy='22.02' r='.82'/><circle cx='148.2' cy='30.02' r='.89'/><circle cx='6.1' cy='24.39' r='.86'/><circle cx='130.26' cy='16.7' r='.65'/><circle cx='151.68' cy='12.72' r='.66'/><circle cx='143.75' cy='24.13' r='.8'/><circle cx='134.63' cy='26.85' r='.66'/><circle cx='129.27' cy='.11' r='.58'/><circle cx='1.3' cy='23.51' r='.8'/><circle cx='153.83' cy='5.1' r='.94'/><circle cx='129.86' cy='11.98' r='.71'/></g></svg>");animation:th-space-driftx 213s linear infinite}
body[data-theme="space"] .th-frame > i:nth-child(5){z-index:4}
body[data-theme="space"] .th-frame > i:nth-child(5)::before{
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='40' viewBox='0 0 160 40'><g fill='%23eef0ff' fill-opacity='.78'><circle cx='104.68' cy='.14' r='1.26'/><circle cx='17.62' cy='17.49' r='1.14'/></g><g fill='%23eef0ff' fill-opacity='.92'><circle cx='32.95' cy='32.6' r='1.35'/><circle cx='158.62' cy='16.29' r='1.15'/><circle cx='144.97' cy='7.67' r='.94'/><circle cx='20.64' cy='13.69' r='1.01'/><circle cx='49.55' cy='27.28' r='1.03'/><circle cx='15.63' cy='2.94' r='1.32'/><circle cx='44.39' cy='11.52' r='.99'/><circle cx='11.85' cy='.24' r='1.12'/></g><g fill='%23eef0ff' fill-opacity='1'><circle cx='10.27' cy='15.57' r='1.36'/><circle cx='61.48' cy='23.69' r='1.38'/><circle cx='2.95' cy='15.79' r='1.03'/><circle cx='146.98' cy='19.5' r='1.26'/><circle cx='91.22' cy='22.86' r='1.09'/><circle cx='159.94' cy='31.53' r='1.23'/><circle cx='-.06' cy='31.53' r='1.23'/><circle cx='94.28' cy='29.63' r='.93'/><circle cx='154.99' cy='25.68' r='1.36'/></g><g fill='%23eef0ff' fill-opacity='.5'><path d='M32.95,28.65 L33.25,32.6 L32.95,36.55 L32.65,32.6 Z M29.01,32.6 L32.95,32.3 L36.9,32.6 L32.95,32.9 Z'/><path d='M10.27,11.61 L10.57,15.57 L10.27,19.53 L9.97,15.57 Z M6.31,15.57 L10.27,15.27 L14.23,15.57 L10.27,15.87 Z'/></g></svg>");animation:th-space-driftx 140s linear infinite}
/* 6, 7 and 8 THE LEFT EDGE AT THREE DEPTHS. They run down. Tile 23x240, with a 14px fade at each
   end to rub out the cut across the tile */
body[data-theme="space"] .th-frame > i:nth-child(6),
body[data-theme="space"] .th-frame > i:nth-child(7),
body[data-theme="space"] .th-frame > i:nth-child(8),
body[data-theme="space"] .th-frame > i:nth-child(9),
body[data-theme="space"] .th-frame > i:nth-child(10),
body[data-theme="space"] .th-frame > i:nth-child(11){
  top:32px;bottom:10px;width:23px;
  -webkit-mask:linear-gradient(180deg,transparent 0,#000 14px,#000 calc(100% - 14px),transparent 100%);
  mask:linear-gradient(180deg,transparent 0,#000 14px,#000 calc(100% - 14px),transparent 100%)}
body[data-theme="space"] .th-frame > i:nth-child(6),
body[data-theme="space"] .th-frame > i:nth-child(7),
body[data-theme="space"] .th-frame > i:nth-child(8){left:0}
body[data-theme="space"] .th-frame > i:nth-child(6)::before,
body[data-theme="space"] .th-frame > i:nth-child(7)::before,
body[data-theme="space"] .th-frame > i:nth-child(8)::before{
  left:0;right:0;top:-240px;bottom:0;background-repeat:repeat-y;background-size:23px 240px}
body[data-theme="space"] .th-frame > i:nth-child(6){z-index:1}
body[data-theme="space"] .th-frame > i:nth-child(6)::before{
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='23' height='240' viewBox='0 0 23 240'><g fill='%236a73a8' fill-opacity='.34'><circle cx='10.67' cy='160.54' r='.42'/><circle cx='19.41' cy='136.58' r='.58'/><circle cx='15.62' cy='111.12' r='.4'/><circle cx='2.2' cy='216.25' r='.59'/><circle cx='4.97' cy='178.81' r='.36'/><circle cx='6.93' cy='133.47' r='.58'/><circle cx='1.19' cy='210.93' r='.38'/><circle cx='8.21' cy='26.08' r='.48'/><circle cx='3.48' cy='112.66' r='.45'/><circle cx='17.88' cy='181.47' r='.48'/><circle cx='3.23' cy='175.51' r='.57'/><circle cx='2.49' cy='171.32' r='.59'/><circle cx='18.82' cy='16.6' r='.39'/><circle cx='11.84' cy='217.17' r='.58'/><circle cx='12.33' cy='123.31' r='.52'/><circle cx='12.98' cy='162.25' r='.36'/><circle cx='2.98' cy='153.4' r='.39'/><circle cx='19.45' cy='144.13' r='.34'/><circle cx='19.74' cy='148.68' r='.34'/><circle cx='12.8' cy='214.77' r='.51'/><circle cx='14.52' cy='60.28' r='.56'/><circle cx='1.41' cy='28.4' r='.51'/><circle cx='8.43' cy='111.46' r='.52'/><circle cx='2.22' cy='28.03' r='.42'/><circle cx='19.92' cy='210.6' r='.43'/><circle cx='5.14' cy='106.97' r='.41'/><circle cx='22.25' cy='142.93' r='.5'/><circle cx='8.93' cy='164.61' r='.6'/><circle cx='15.5' cy='158.43' r='.44'/><circle cx='17.81' cy='180.05' r='.56'/><circle cx='6.76' cy='236.87' r='.39'/><circle cx='12.2' cy='26.67' r='.43'/><circle cx='9.93' cy='212.14' r='.6'/><circle cx='20.83' cy='138.41' r='.4'/><circle cx='.54' cy='43.85' r='.54'/><circle cx='1.56' cy='183.49' r='.61'/><circle cx='6.03' cy='215.48' r='.52'/><circle cx='9.5' cy='179.92' r='.48'/><circle cx='2.78' cy='192.46' r='.36'/><circle cx='9.7' cy='65.29' r='.39'/><circle cx='8.7' cy='182.31' r='.47'/><circle cx='3.99' cy='166.02' r='.6'/><circle cx='1.24' cy='215.93' r='.43'/><circle cx='11.95' cy='181.02' r='.61'/><circle cx='3.08' cy='177.25' r='.52'/><circle cx='4.76' cy='103.7' r='.45'/><circle cx='14.83' cy='105.12' r='.61'/><circle cx='4.04' cy='230.82' r='.53'/><circle cx='1.81' cy='117.19' r='.6'/><circle cx='13.84' cy='33.79' r='.49'/><circle cx='2.36' cy='195.55' r='.55'/><circle cx='13.74' cy='68.54' r='.5'/><circle cx='4.82' cy='205.89' r='.43'/><circle cx='6.69' cy='199.71' r='.59'/><circle cx='22.51' cy='162.75' r='.55'/><circle cx='9.59' cy='215.35' r='.51'/><circle cx='7.76' cy='171.51' r='.41'/><circle cx='3.48' cy='191.46' r='.5'/><circle cx='5.6' cy='219.2' r='.39'/><circle cx='15.35' cy='158.88' r='.37'/><circle cx='7.34' cy='203.56' r='.34'/><circle cx='4.73' cy='205.6' r='.45'/><circle cx='.76' cy='187.48' r='.43'/><circle cx='5.36' cy='158.78' r='.56'/><circle cx='19.67' cy='28.55' r='.35'/><circle cx='7.11' cy='172.64' r='.44'/><circle cx='17.31' cy='126.59' r='.54'/><circle cx='2.18' cy='221' r='.38'/></g><g fill='%236a73a8' fill-opacity='.46'><circle cx='2.04' cy='16.89' r='.43'/><circle cx='18.2' cy='188.71' r='.34'/><circle cx='.14' cy='165.86' r='.33'/><circle cx='1.55' cy='212.27' r='.53'/><circle cx='1.02' cy='147.12' r='.56'/><circle cx='12.31' cy='158.5' r='.6'/><circle cx='16.79' cy='191.54' r='.53'/><circle cx='20.72' cy='148.02' r='.6'/><circle cx='15.45' cy='203.96' r='.52'/><circle cx='8.14' cy='204.52' r='.43'/><circle cx='9.14' cy='164.24' r='.47'/><circle cx='8.58' cy='117.58' r='.43'/><circle cx='10.18' cy='58.22' r='.35'/><circle cx='22.32' cy='145.45' r='.38'/><circle cx='2.41' cy='222.07' r='.52'/><circle cx='4.04' cy='210.43' r='.5'/><circle cx='10.14' cy='160.42' r='.52'/><circle cx='14.68' cy='168.33' r='.56'/><circle cx='15.92' cy='212.26' r='.38'/><circle cx='7.61' cy='198.06' r='.61'/><circle cx='5.08' cy='36.51' r='.48'/><circle cx='2.58' cy='133.38' r='.4'/><circle cx='21.28' cy='170.65' r='.32'/><circle cx='20.38' cy='117.04' r='.43'/><circle cx='6.33' cy='194.12' r='.6'/><circle cx='13.37' cy='101.51' r='.47'/><circle cx='14.04' cy='11.14' r='.37'/><circle cx='9.44' cy='116.12' r='.34'/><circle cx='4.89' cy='146.42' r='.59'/><circle cx='8.38' cy='38.45' r='.43'/><circle cx='.24' cy='173.4' r='.35'/><circle cx='4.68' cy='135.75' r='.59'/><circle cx='13.16' cy='178.96' r='.6'/><circle cx='16.22' cy='15.65' r='.56'/><circle cx='7.7' cy='145.95' r='.42'/><circle cx='14.09' cy='130.16' r='.32'/><circle cx='1.22' cy='171.13' r='.56'/><circle cx='8.56' cy='233.34' r='.55'/><circle cx='10.54' cy='133.1' r='.6'/><circle cx='6.21' cy='124.33' r='.39'/><circle cx='7.28' cy='38.65' r='.55'/><circle cx='5.47' cy='137.47' r='.56'/><circle cx='8.79' cy='164.71' r='.41'/><circle cx='11.32' cy='104.86' r='.44'/><circle cx='16.88' cy='168.43' r='.51'/><circle cx='.36' cy='177.93' r='.42'/><circle cx='21.14' cy='53.95' r='.47'/><circle cx='12.24' cy='166.69' r='.57'/><circle cx='21.69' cy='60.39' r='.49'/><circle cx='8.63' cy='208.27' r='.56'/><circle cx='10.79' cy='58.6' r='.58'/><circle cx='11.21' cy='173.76' r='.39'/><circle cx='15.56' cy='109.98' r='.39'/><circle cx='10.01' cy='152.83' r='.45'/><circle cx='13.45' cy='176.87' r='.53'/><circle cx='19.3' cy='119.88' r='.62'/><circle cx='7.62' cy='119.48' r='.53'/><circle cx='4.95' cy='207.07' r='.56'/><circle cx='13.06' cy='101.26' r='.42'/></g><g fill='%236a73a8' fill-opacity='.58'><circle cx='13.93' cy='162.2' r='.51'/><circle cx='15.81' cy='159.62' r='.52'/><circle cx='.93' cy='109.18' r='.62'/><circle cx='14.18' cy='108.5' r='.54'/><circle cx='6.63' cy='14.84' r='.57'/><circle cx='5.85' cy='181.46' r='.54'/><circle cx='12.94' cy='171.84' r='.49'/><circle cx='7.41' cy='160.48' r='.39'/><circle cx='19.84' cy='218.45' r='.55'/><circle cx='5.2' cy='204.87' r='.61'/><circle cx='4.07' cy='84.99' r='.49'/><circle cx='8.39' cy='41.4' r='.38'/><circle cx='18.62' cy='116.19' r='.47'/><circle cx='8.58' cy='160.67' r='.36'/><circle cx='2.49' cy='174.39' r='.46'/><circle cx='16.35' cy='164.98' r='.57'/><circle cx='12.56' cy='200.63' r='.47'/><circle cx='4.59' cy='160.75' r='.48'/><circle cx='11.37' cy='146.82' r='.35'/><circle cx='3.55' cy='186.53' r='.45'/><circle cx='13.06' cy='173.73' r='.45'/><circle cx='12.07' cy='81.31' r='.35'/><circle cx='19.29' cy='126.04' r='.39'/><circle cx='11.24' cy='167.57' r='.42'/><circle cx='1.53' cy='100.71' r='.47'/><circle cx='20.2' cy='151.61' r='.55'/><circle cx='6.25' cy='224.64' r='.4'/><circle cx='8.32' cy='205.27' r='.36'/><circle cx='7.47' cy='221.5' r='.4'/><circle cx='5.7' cy='151.97' r='.61'/><circle cx='5.26' cy='133.04' r='.58'/><circle cx='3.56' cy='88.91' r='.35'/><circle cx='12.92' cy='227.51' r='.61'/><circle cx='8.3' cy='133.6' r='.47'/><circle cx='2.44' cy='209.6' r='.37'/><circle cx='10.78' cy='185.77' r='.35'/><circle cx='13.45' cy='222.21' r='.51'/><circle cx='4.99' cy='104.11' r='.47'/><circle cx='15.63' cy='70.8' r='.33'/><circle cx='5.44' cy='154.6' r='.58'/><circle cx='9.28' cy='58.6' r='.37'/><circle cx='9.83' cy='198.86' r='.43'/><circle cx='6.91' cy='113.94' r='.35'/><circle cx='8.8' cy='130.91' r='.53'/><circle cx='9.8' cy='147.09' r='.38'/><circle cx='18.71' cy='156.7' r='.56'/><circle cx='12.79' cy='105.68' r='.58'/><circle cx='16.43' cy='32.51' r='.55'/><circle cx='7.64' cy='201.22' r='.4'/><circle cx='18.24' cy='18.26' r='.37'/><circle cx='11.25' cy='114.14' r='.5'/><circle cx='2.46' cy='11.13' r='.47'/><circle cx='6.23' cy='216.98' r='.39'/><circle cx='3.33' cy='226.39' r='.58'/><circle cx='1.42' cy='202.22' r='.58'/><circle cx='13.88' cy='12.58' r='.61'/><circle cx='8.38' cy='58' r='.51'/><circle cx='7.06' cy='175.54' r='.37'/><circle cx='2.27' cy='154.17' r='.43'/><circle cx='5.51' cy='202.07' r='.55'/><circle cx='18.68' cy='58.06' r='.57'/><circle cx='18.63' cy='216.09' r='.33'/><circle cx='13.05' cy='4.62' r='.51'/></g></svg>");animation:th-space-drifty 480s linear infinite}
body[data-theme="space"] .th-frame > i:nth-child(7){z-index:2}
body[data-theme="space"] .th-frame > i:nth-child(7)::before{
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='23' height='240' viewBox='0 0 23 240'><g fill='%23aab3e2' fill-opacity='.55'><circle cx='10.69' cy='78.43' r='.83'/><circle cx='14.42' cy='223.22' r='.7'/><circle cx='5.07' cy='29.95' r='.63'/><circle cx='4.26' cy='225.74' r='.6'/><circle cx='16.69' cy='210.58' r='.85'/><circle cx='13' cy='6.33' r='.56'/><circle cx='15.52' cy='88.1' r='.71'/><circle cx='.5' cy='56.95' r='.73'/><circle cx='12.29' cy='91.73' r='.59'/><circle cx='5.7' cy='42.06' r='.74'/><circle cx='20.15' cy='114.21' r='.86'/><circle cx='21.38' cy='93.24' r='.84'/><circle cx='13.25' cy='171.33' r='.66'/><circle cx='8.67' cy='215.84' r='.8'/><circle cx='2.73' cy='225.44' r='.59'/><circle cx='5.69' cy='91.63' r='.76'/><circle cx='7.49' cy='72.81' r='.91'/><circle cx='3.1' cy='106.23' r='.81'/><circle cx='16.35' cy='97.32' r='.8'/><circle cx='3.12' cy='66.25' r='.72'/><circle cx='21.66' cy='53.55' r='.69'/><circle cx='10.47' cy='89.83' r='.9'/><circle cx='8.4' cy='66.66' r='.71'/><circle cx='3.45' cy='109.47' r='.95'/><circle cx='15.65' cy='235.79' r='.71'/></g><g fill='%23aab3e2' fill-opacity='.7'><circle cx='9.42' cy='182.99' r='.9'/><circle cx='4.56' cy='152.15' r='.92'/><circle cx='.89' cy='202.56' r='.83'/><circle cx='14.33' cy='79.81' r='.73'/><circle cx='1.73' cy='234.77' r='.85'/><circle cx='4.69' cy='90.64' r='.56'/><circle cx='5.88' cy='118.59' r='.82'/><circle cx='11.88' cy='14.32' r='.76'/><circle cx='12.57' cy='6.05' r='.93'/><circle cx='20.08' cy='239.05' r='.56'/><circle cx='17.76' cy='57.58' r='.75'/><circle cx='1.19' cy='131.22' r='.61'/><circle cx='13.46' cy='151.8' r='.86'/><circle cx='.53' cy='104.56' r='.85'/><circle cx='4.38' cy='170.62' r='.7'/><circle cx='22.86' cy='100.92' r='.71'/><circle cx='7.12' cy='133.2' r='.89'/><circle cx='4.61' cy='141.72' r='.65'/><circle cx='10.22' cy='152.91' r='.77'/><circle cx='18.71' cy='195.52' r='.63'/><circle cx='5.79' cy='141.58' r='.58'/><circle cx='21' cy='101.93' r='.87'/><circle cx='.7' cy='185.56' r='.72'/><circle cx='9.91' cy='100.89' r='.84'/><circle cx='15.73' cy='103.27' r='.79'/><circle cx='7.46' cy='219.74' r='.56'/><circle cx='22.1' cy='88.45' r='.55'/></g><g fill='%23aab3e2' fill-opacity='.86'><circle cx='1.32' cy='58.16' r='.7'/><circle cx='7.46' cy='26.66' r='.82'/><circle cx='2.3' cy='74.55' r='.84'/><circle cx='12.77' cy='107.79' r='.93'/><circle cx='13.93' cy='66.85' r='.61'/><circle cx='10.89' cy='181.52' r='.65'/><circle cx='1.14' cy='33.47' r='.7'/><circle cx='3.98' cy='63.42' r='.87'/><circle cx='16.2' cy='159.29' r='.92'/><circle cx='8.99' cy='188.65' r='.93'/><circle cx='8.54' cy='84.41' r='.91'/><circle cx='10.9' cy='93.48' r='.74'/><circle cx='1.35' cy='141.64' r='.85'/><circle cx='18.36' cy='94.09' r='.74'/><circle cx='6.42' cy='143.06' r='.95'/><circle cx='15.74' cy='130.45' r='.63'/><circle cx='10.74' cy='137.32' r='.82'/><circle cx='12.91' cy='101.51' r='.61'/></g></svg>");animation:th-space-drifty 320s linear infinite}
body[data-theme="space"] .th-frame > i:nth-child(8){z-index:4}
body[data-theme="space"] .th-frame > i:nth-child(8)::before{
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='23' height='240' viewBox='0 0 23 240'><g fill='%23eef0ff' fill-opacity='.78'><circle cx='7.77' cy='225.3' r='1.23'/><circle cx='1.45' cy='62' r='1.18'/><circle cx='15.48' cy='68.32' r='1.2'/><circle cx='17.25' cy='183.7' r='1.18'/></g><g fill='%23eef0ff' fill-opacity='.92'><circle cx='8.11' cy='30.63' r='1.43'/><circle cx='3.58' cy='20.45' r='1.38'/><circle cx='18.37' cy='56.38' r='1.23'/><circle cx='3.69' cy='42.6' r='1.32'/><circle cx='9.79' cy='44.39' r='1.49'/><circle cx='2.56' cy='118.46' r='1.28'/><circle cx='6.2' cy='1.31' r='1.11'/><circle cx='14.38' cy='34.95' r='.9'/><circle cx='9.27' cy='152.74' r='.97'/><circle cx='11.82' cy='37.65' r='1.08'/><circle cx='7.96' cy='138.06' r='1.25'/></g><g fill='%23eef0ff' fill-opacity='1'><circle cx='11.87' cy='227.22' r='1.12'/><circle cx='9' cy='142.53' r='1.45'/><circle cx='3.88' cy='.51' r='1.29'/><circle cx='3.88' cy='240.51' r='1.29'/><circle cx='22.05' cy='162.05' r='.97'/><circle cx='3.45' cy='15.32' r='1.29'/><circle cx='11.04' cy='101.02' r='1.12'/><circle cx='6.93' cy='46.86' r='1.02'/><circle cx='10.42' cy='123.48' r='1.27'/><circle cx='18.78' cy='172.98' r='.92'/></g><g fill='%23eef0ff' fill-opacity='.5'><path d='M9,138.48 L9.3,142.53 L9,146.58 L8.7,142.53 Z M4.94,142.53 L9,142.23 L13.05,142.53 L9,142.83 Z'/><path d='M7.77,221.46 L8.07,225.3 L7.77,229.13 L7.47,225.3 Z M3.94,225.3 L7.77,225 L11.6,225.3 L7.77,225.6 Z'/><path d='M8.11,26.6 L8.41,30.63 L8.11,34.67 L7.81,30.63 Z M4.07,30.63 L8.11,30.33 L12.14,30.63 L8.11,30.93 Z'/></g></svg>");animation:th-space-drifty 210s linear infinite}
/* 9, 10 and 11 THE RIGHT EDGE AT THREE DEPTHS. They run up, against the left edge, so the whole
   sky turns one way */
body[data-theme="space"] .th-frame > i:nth-child(9),
body[data-theme="space"] .th-frame > i:nth-child(10),
body[data-theme="space"] .th-frame > i:nth-child(11){right:0}
body[data-theme="space"] .th-frame > i:nth-child(9)::before,
body[data-theme="space"] .th-frame > i:nth-child(10)::before,
body[data-theme="space"] .th-frame > i:nth-child(11)::before{
  left:0;right:0;top:0;bottom:-240px;background-repeat:repeat-y;background-size:23px 240px}
body[data-theme="space"] .th-frame > i:nth-child(9){z-index:1}
body[data-theme="space"] .th-frame > i:nth-child(9)::before{
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='23' height='240' viewBox='0 0 23 240'><g fill='%236a73a8' fill-opacity='.34'><circle cx='12.02' cy='60.93' r='.34'/><circle cx='2.23' cy='21.79' r='.57'/><circle cx='15.96' cy='54.42' r='.46'/><circle cx='11.45' cy='189.98' r='.53'/><circle cx='15.56' cy='89.22' r='.43'/><circle cx='5.06' cy='21.45' r='.61'/><circle cx='14.01' cy='36.97' r='.37'/><circle cx='19.58' cy='8.36' r='.5'/><circle cx='2.93' cy='47.14' r='.44'/><circle cx='3.86' cy='181.83' r='.53'/><circle cx='7.77' cy='33.95' r='.32'/><circle cx='6.03' cy='124.6' r='.53'/><circle cx='2.22' cy='31.71' r='.49'/><circle cx='20.92' cy='83.22' r='.45'/><circle cx='3.99' cy='94.49' r='.55'/><circle cx='18.68' cy='41.54' r='.47'/><circle cx='7.45' cy='111.56' r='.59'/><circle cx='4.53' cy='69.87' r='.43'/><circle cx='18.61' cy='63.73' r='.33'/><circle cx='9.13' cy='70.14' r='.53'/><circle cx='5.18' cy='41.52' r='.55'/><circle cx='13.59' cy='37.62' r='.35'/><circle cx='9.98' cy='190.48' r='.4'/><circle cx='3.11' cy='56.75' r='.52'/><circle cx='6.7' cy='113' r='.48'/><circle cx='4.54' cy='28.94' r='.47'/><circle cx='16.72' cy='43.19' r='.34'/><circle cx='15.32' cy='17.32' r='.56'/><circle cx='19.18' cy='14.07' r='.33'/><circle cx='7.7' cy='14.76' r='.4'/><circle cx='17.07' cy='235.53' r='.61'/><circle cx='.75' cy='43.77' r='.33'/><circle cx='2.02' cy='91.21' r='.51'/><circle cx='1.24' cy='230' r='.43'/><circle cx='8.36' cy='124.5' r='.57'/><circle cx='14.28' cy='11.95' r='.35'/><circle cx='11.54' cy='213.91' r='.34'/><circle cx='9.03' cy='223.65' r='.42'/><circle cx='11.26' cy='68.12' r='.58'/><circle cx='17.98' cy='31.34' r='.52'/><circle cx='13.32' cy='177.59' r='.47'/><circle cx='15.75' cy='112.76' r='.51'/><circle cx='1.57' cy='226.47' r='.46'/><circle cx='18' cy='17.15' r='.44'/><circle cx='.95' cy='226.24' r='.33'/><circle cx='8.06' cy='11.38' r='.48'/><circle cx='16.89' cy='231.79' r='.36'/><circle cx='2.04' cy='10.34' r='.34'/><circle cx='6.93' cy='45.62' r='.42'/><circle cx='5.67' cy='229.91' r='.46'/><circle cx='8.98' cy='40.45' r='.52'/><circle cx='9.4' cy='231.53' r='.46'/><circle cx='6.27' cy='50.27' r='.58'/><circle cx='9.44' cy='225.63' r='.45'/><circle cx='4.71' cy='116.85' r='.53'/><circle cx='.03' cy='131.73' r='.43'/><circle cx='14.94' cy='233.84' r='.38'/><circle cx='5.59' cy='1.41' r='.47'/><circle cx='2.59' cy='54.46' r='.41'/><circle cx='3.26' cy='213.73' r='.36'/><circle cx='14.95' cy='150.6' r='.44'/><circle cx='13.88' cy='31.84' r='.39'/><circle cx='.46' cy='107.55' r='.37'/><circle cx='10.37' cy='121.38' r='.62'/><circle cx='20.16' cy='1.62' r='.61'/></g><g fill='%236a73a8' fill-opacity='.46'><circle cx='.07' cy='20.99' r='.5'/><circle cx='11.64' cy='44.09' r='.44'/><circle cx='6.26' cy='141.81' r='.45'/><circle cx='22.65' cy='60.42' r='.39'/><circle cx='12.08' cy='219.2' r='.61'/><circle cx='5.5' cy='1.49' r='.51'/><circle cx='12.69' cy='63.94' r='.56'/><circle cx='5.01' cy='62.37' r='.55'/><circle cx='3.45' cy='233.24' r='.44'/><circle cx='15.77' cy='18.43' r='.46'/><circle cx='15.25' cy='211.79' r='.57'/><circle cx='22.71' cy='168.94' r='.35'/><circle cx='21.95' cy='42.62' r='.36'/><circle cx='1.03' cy='215.63' r='.53'/><circle cx='13.95' cy='24.75' r='.6'/><circle cx='4.99' cy='71.26' r='.48'/><circle cx='20.46' cy='70.61' r='.5'/><circle cx='17.99' cy='237.23' r='.5'/><circle cx='8.56' cy='105.93' r='.47'/><circle cx='4.64' cy='172.48' r='.44'/><circle cx='11.76' cy='124.24' r='.46'/><circle cx='1.98' cy='237.02' r='.35'/><circle cx='11.11' cy='11.86' r='.35'/><circle cx='4.3' cy='93.46' r='.54'/><circle cx='13.21' cy='38.81' r='.56'/><circle cx='2.24' cy='119.46' r='.43'/><circle cx='18.18' cy='66.09' r='.44'/><circle cx='7.6' cy='226.78' r='.49'/><circle cx='17.73' cy='9.12' r='.34'/><circle cx='7.85' cy='7.92' r='.41'/><circle cx='.27' cy='209.29' r='.49'/><circle cx='8.78' cy='235.87' r='.61'/><circle cx='21.09' cy='229.25' r='.6'/><circle cx='1.56' cy='165.48' r='.51'/><circle cx='2.68' cy='190.37' r='.52'/><circle cx='14.32' cy='111.78' r='.32'/><circle cx='14.17' cy='220.04' r='.6'/><circle cx='8.33' cy='180.8' r='.61'/><circle cx='5.48' cy='28.33' r='.58'/><circle cx='2.22' cy='6.46' r='.34'/><circle cx='7.96' cy='113.37' r='.45'/><circle cx='10.66' cy='83.38' r='.59'/><circle cx='5.99' cy='78.06' r='.58'/><circle cx='1.51' cy='234.97' r='.35'/><circle cx='5' cy='66.05' r='.35'/><circle cx='.53' cy='229.93' r='.48'/><circle cx='6.09' cy='161.81' r='.34'/><circle cx='1.27' cy='194.75' r='.47'/><circle cx='17.72' cy='17.11' r='.44'/><circle cx='9.4' cy='229.24' r='.52'/><circle cx='10.62' cy='78.4' r='.61'/><circle cx='7.3' cy='217.54' r='.61'/><circle cx='4.1' cy='26.95' r='.49'/><circle cx='5.74' cy='131.24' r='.49'/><circle cx='18.33' cy='83.56' r='.43'/><circle cx='11.46' cy='66.97' r='.45'/><circle cx='19.72' cy='38.05' r='.33'/><circle cx='20.48' cy='108.63' r='.33'/><circle cx='21.09' cy='81.97' r='.37'/><circle cx='11.68' cy='234.02' r='.57'/><circle cx='1.41' cy='84.38' r='.37'/><circle cx='8.31' cy='28.53' r='.62'/><circle cx='8.53' cy='56.69' r='.38'/><circle cx='2.13' cy='103.05' r='.51'/><circle cx='9.98' cy='63.74' r='.58'/><circle cx='5.99' cy='40.36' r='.47'/><circle cx='6.86' cy='47.09' r='.34'/><circle cx='12.82' cy='70.44' r='.39'/></g><g fill='%236a73a8' fill-opacity='.58'><circle cx='19.4' cy='5.12' r='.32'/><circle cx='6.25' cy='10.13' r='.45'/><circle cx='16.36' cy='225.33' r='.35'/><circle cx='2.09' cy='99.53' r='.36'/><circle cx='8.46' cy='87.41' r='.45'/><circle cx='1' cy='8.44' r='.38'/><circle cx='7.11' cy='148.87' r='.51'/><circle cx='2.42' cy='38.89' r='.53'/><circle cx='17.51' cy='59.91' r='.37'/><circle cx='7.72' cy='3.4' r='.47'/><circle cx='14.5' cy='23.01' r='.48'/><circle cx='7.29' cy='21.05' r='.58'/><circle cx='11.16' cy='205.27' r='.36'/><circle cx='4.28' cy='175.24' r='.47'/><circle cx='17.66' cy='66.48' r='.33'/><circle cx='5.38' cy='56.84' r='.6'/><circle cx='9.79' cy='237.5' r='.51'/><circle cx='10.3' cy='57.31' r='.62'/><circle cx='3.16' cy='62.51' r='.36'/><circle cx='16.76' cy='32.72' r='.35'/><circle cx='.07' cy='74.56' r='.53'/><circle cx='9.42' cy='80.49' r='.6'/><circle cx='9.3' cy='161.49' r='.59'/><circle cx='5.09' cy='37.42' r='.4'/><circle cx='15.91' cy='50.89' r='.54'/><circle cx='11.51' cy='42.96' r='.5'/><circle cx='3.89' cy='11.1' r='.48'/><circle cx='10.02' cy='70.16' r='.44'/><circle cx='20.28' cy='80' r='.6'/><circle cx='7.38' cy='185.05' r='.42'/><circle cx='2.3' cy='86.29' r='.47'/><circle cx='10.53' cy='8.87' r='.53'/><circle cx='22.15' cy='41.03' r='.56'/><circle cx='13.82' cy='51.43' r='.57'/><circle cx='3.46' cy='54.29' r='.55'/><circle cx='14.24' cy='26.24' r='.54'/><circle cx='11.2' cy='234.05' r='.34'/><circle cx='9.79' cy='167.57' r='.6'/><circle cx='10.7' cy='82.56' r='.32'/><circle cx='16.16' cy='86.03' r='.45'/><circle cx='.92' cy='239.23' r='.6'/><circle cx='15.62' cy='235.45' r='.44'/><circle cx='8.83' cy='196.79' r='.39'/><circle cx='20.76' cy='39.29' r='.56'/><circle cx='.9' cy='157.61' r='.4'/><circle cx='5.64' cy='239.65' r='.48'/><circle cx='5.64' cy='-.35' r='.48'/><circle cx='13.5' cy='141.69' r='.47'/><circle cx='1.32' cy='3.9' r='.54'/><circle cx='6.56' cy='90.61' r='.38'/><circle cx='16.28' cy='51.38' r='.57'/><circle cx='12.1' cy='224.59' r='.46'/><circle cx='15.06' cy='228.58' r='.35'/><circle cx='12.37' cy='7.32' r='.36'/><circle cx='7.09' cy='68.95' r='.35'/><circle cx='19.14' cy='51.38' r='.6'/><circle cx='4.88' cy='229.4' r='.47'/><circle cx='1.69' cy='136.69' r='.44'/></g></svg>");animation:th-space-driftu 480s linear infinite}
body[data-theme="space"] .th-frame > i:nth-child(10){z-index:2}
body[data-theme="space"] .th-frame > i:nth-child(10)::before{
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='23' height='240' viewBox='0 0 23 240'><g fill='%23aab3e2' fill-opacity='.55'><circle cx='20.44' cy='130.39' r='.74'/><circle cx='10.74' cy='14.06' r='.88'/><circle cx='20.24' cy='225.06' r='.76'/><circle cx='5.55' cy='211.45' r='.77'/><circle cx='5.99' cy='24.02' r='.58'/><circle cx='5.33' cy='67.95' r='.85'/><circle cx='8.48' cy='21.53' r='.76'/><circle cx='13.5' cy='43.09' r='.67'/><circle cx='21.76' cy='6.39' r='.6'/><circle cx='3.49' cy='70.32' r='.68'/><circle cx='3.92' cy='20.44' r='.92'/><circle cx='.75' cy='220.86' r='.66'/><circle cx='2.17' cy='4.04' r='.85'/><circle cx='4.79' cy='182.59' r='.69'/><circle cx='4.49' cy='150.59' r='.57'/><circle cx='6.28' cy='42.7' r='.84'/><circle cx='22.87' cy='59.11' r='.68'/><circle cx='16.91' cy='224.01' r='.86'/><circle cx='17.51' cy='230.24' r='.67'/><circle cx='3.35' cy='6.76' r='.69'/><circle cx='3.69' cy='75.53' r='.91'/><circle cx='4.74' cy='38.71' r='.72'/></g><g fill='%23aab3e2' fill-opacity='.7'><circle cx='.46' cy='223.86' r='.64'/><circle cx='1.89' cy='26.97' r='.69'/><circle cx='17.92' cy='33.72' r='.65'/><circle cx='1.42' cy='60.35' r='.65'/><circle cx='21.27' cy='103.48' r='.77'/><circle cx='2.6' cy='76.19' r='.76'/><circle cx='4.35' cy='44.55' r='.63'/><circle cx='17.95' cy='84.16' r='.79'/><circle cx='18.66' cy='113.61' r='.7'/><circle cx='6.17' cy='186.08' r='.69'/><circle cx='7.49' cy='57.37' r='.59'/><circle cx='2.92' cy='37.53' r='.81'/><circle cx='3.44' cy='216.7' r='.86'/><circle cx='10.92' cy='36.39' r='.71'/><circle cx='7.4' cy='44.25' r='.84'/><circle cx='13.19' cy='201.97' r='.87'/><circle cx='1.66' cy='14.07' r='.87'/><circle cx='15.74' cy='14.44' r='.61'/><circle cx='10.91' cy='182.54' r='.74'/><circle cx='16.21' cy='38.44' r='.81'/></g><g fill='%23aab3e2' fill-opacity='.86'><circle cx='6.45' cy='35.91' r='.67'/><circle cx='5.67' cy='197.35' r='.58'/><circle cx='14.02' cy='66.99' r='.91'/><circle cx='11.44' cy='5.08' r='.63'/><circle cx='19.86' cy='31.48' r='.79'/><circle cx='8.94' cy='206.32' r='.94'/><circle cx='18.66' cy='35.36' r='.67'/><circle cx='16.68' cy='14.78' r='.67'/><circle cx='8.77' cy='28.85' r='.89'/><circle cx='7.63' cy='25.11' r='.79'/><circle cx='20.02' cy='46.64' r='.81'/><circle cx='1.69' cy='210.87' r='.67'/><circle cx='15.36' cy='183.76' r='.8'/><circle cx='14.44' cy='176.15' r='.92'/><circle cx='20.34' cy='208.85' r='.74'/><circle cx='4.71' cy='6.57' r='.55'/><circle cx='11.73' cy='164.91' r='.82'/><circle cx='5.23' cy='47.06' r='.56'/><circle cx='6.66' cy='54.52' r='.8'/><circle cx='7.95' cy='142.26' r='.82'/><circle cx='5.1' cy='32.48' r='.79'/><circle cx='.23' cy='106.12' r='.69'/><circle cx='9.47' cy='155.63' r='.71'/><circle cx='14.78' cy='94.04' r='.81'/><circle cx='5.71' cy='78.06' r='.75'/><circle cx='8.06' cy='207.81' r='.6'/><circle cx='12.38' cy='227.18' r='.89'/><circle cx='17.52' cy='78.88' r='.85'/></g></svg>");animation:th-space-driftu 320s linear infinite}
body[data-theme="space"] .th-frame > i:nth-child(11){z-index:4}
body[data-theme="space"] .th-frame > i:nth-child(11)::before{
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='23' height='240' viewBox='0 0 23 240'><g fill='%23eef0ff' fill-opacity='.78'><circle cx='14.4' cy='118.62' r='1.28'/><circle cx='2.1' cy='31.47' r='1.5'/><circle cx='11.66' cy='123.35' r='1.44'/><circle cx='16.47' cy='134.56' r='1.09'/><circle cx='15.79' cy='90.58' r='1.04'/><circle cx='.46' cy='137.14' r='1.29'/></g><g fill='%23eef0ff' fill-opacity='.92'><circle cx='17.28' cy='157.11' r='.91'/><circle cx='8.26' cy='87.27' r='.88'/><circle cx='19.5' cy='49.27' r='.87'/><circle cx='7.47' cy='55.38' r='1.37'/><circle cx='1.56' cy='229.31' r='1.18'/><circle cx='4.84' cy='174.03' r='1.31'/></g><g fill='%23eef0ff' fill-opacity='1'><circle cx='4.94' cy='121.26' r='1.13'/><circle cx='.48' cy='145.17' r='1.15'/><circle cx='6.88' cy='.33' r='1.46'/><circle cx='6.88' cy='240.33' r='1.46'/><circle cx='16.57' cy='183.75' r='1.14'/><circle cx='8.64' cy='112.37' r='.91'/><circle cx='19.26' cy='125.3' r='1.07'/><circle cx='5.36' cy='5.61' r='1.23'/><circle cx='19.2' cy='161.63' r='1.35'/><circle cx='12.96' cy='89.47' r='1.26'/><circle cx='2.36' cy='164.71' r='1.06'/><circle cx='18.21' cy='58.3' r='1.04'/><circle cx='2.69' cy='134.55' r='1.31'/></g><g fill='%23eef0ff' fill-opacity='.5'><path d='M6.88,-3.73 L7.18,.33 L6.88,4.39 L6.58,.33 Z M2.82,.33 L6.88,.03 L10.93,.33 L6.88,.63 Z'/><path d='M5.36,1.78 L5.66,5.61 L5.36,9.45 L5.06,5.61 Z M1.53,5.61 L5.36,5.31 L9.2,5.61 L5.36,5.91 Z'/><path d='M14.4,114.74 L14.7,118.62 L14.4,122.5 L14.1,118.62 Z M10.52,118.62 L14.4,118.32 L18.28,118.62 L14.4,118.92 Z'/></g></svg>");animation:th-space-driftu 210s linear infinite}
/* PUSH BY EXACTLY ONE PERIOD AND BACK. The drawing is periodic, so 0% and 100% are the same
   picture and the seam never arrives */
@keyframes th-space-driftx{from{transform:translateX(0)}to{transform:translateX(-160px)}}
@keyframes th-space-drifty{from{transform:translateY(0)}to{transform:translateY(240px)}}
@keyframes th-space-driftu{from{transform:translateY(0)}to{transform:translateY(-240px)}}

/* 3c THE EDGE NEAREST THE CURSOR ANSWERS WITH PARALLAX. There is no wind in a vacuum, so depth
   is told by how far a layer moves: the near one a lot, the far one barely */
body[data-theme="space"] .th-frame[data-near-top] > i:nth-child(3){
  animation:th-space-paraxa 1.1s ease-out 0s 1}
body[data-theme="space"] .th-frame[data-near-top] > i:nth-child(4){
  animation:th-space-paraxb 1.1s ease-out .04s 1}
body[data-theme="space"] .th-frame[data-near-top] > i:nth-child(5){
  animation:th-space-paraxc 1.1s ease-out .08s 1}
body[data-theme="space"] .th-frame[data-near-left] > i:nth-child(6),
body[data-theme="space"] .th-frame[data-near-right] > i:nth-child(9){
  animation:th-space-paraya 1.1s ease-out 0s 1}
body[data-theme="space"] .th-frame[data-near-left] > i:nth-child(7),
body[data-theme="space"] .th-frame[data-near-right] > i:nth-child(10){
  animation:th-space-parayb 1.1s ease-out .04s 1}
body[data-theme="space"] .th-frame[data-near-left] > i:nth-child(8),
body[data-theme="space"] .th-frame[data-near-right] > i:nth-child(11){
  animation:th-space-parayc 1.1s ease-out .08s 1}
/* IDENTITY AT BOTH ENDS, so nothing jumps whether the attribute arrives or leaves. It is one
   push and a return with no settling wobble: the endless drift already does that */
@keyframes th-space-paraxa{0%{transform:translateX(0)}38%{transform:translateX(-1px)}100%{transform:translateX(0)}}
@keyframes th-space-paraxb{0%{transform:translateX(0)}38%{transform:translateX(-2px)}100%{transform:translateX(0)}}
@keyframes th-space-paraxc{0%{transform:translateX(0)}38%{transform:translateX(-4.5px)}100%{transform:translateX(0)}}
@keyframes th-space-paraya{0%{transform:translateY(0)}38%{transform:translateY(1px)}100%{transform:translateY(0)}}
@keyframes th-space-parayb{0%{transform:translateY(0)}38%{transform:translateY(2px)}100%{transform:translateY(0)}}
@keyframes th-space-parayc{0%{transform:translateY(0)}38%{transform:translateY(4.5px)}100%{transform:translateY(0)}}

/* 4 THE REGOLITH. The bottom 34px, every object anchored to the card's floor, the tallest 28px */
body.tab-usage[data-theme="space"] .th-floor{
  background:linear-gradient(180deg,transparent 58%,rgba(0,0,0,.42) 100%)}
body.tab-usage[data-theme="space"] .th-floor > i{background-repeat:no-repeat}
/* 1 GROUND TILE 160x34, repeated across. Its top 5px is the darkest part (header, 4) */
body.tab-usage[data-theme="space"] .th-floor > i:nth-child(1){
  left:0;right:0;bottom:0;height:34px;z-index:3;
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='34' viewBox='0 0 160 34'><defs><linearGradient id='sg' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='%23272c52'/><stop offset='.55' stop-color='%231e2242'/><stop offset='1' stop-color='%23141631'/></linearGradient></defs><g fill='%23343a66' fill-opacity='.95'><path d='M15.42,8.85 Q18.18,4.13 22.61,5.17 Q26.49,7.11 26.49,8.85 Z'/><path d='M18.21,8.67 Q21.25,4.77 26.11,5.58 Q30.36,7.09 30.36,8.67 Z'/><path d='M134.55,2.62 Q136.01,-3.33 138.35,-1.94 Q140.4,.63 140.4,2.62 Z'/><path d='M63.78,7.59 Q65.24,1.92 67.59,3.23 Q69.64,5.66 69.64,7.59 Z'/><path d='M23.08,8.44 Q25.33,4.41 28.94,5.26 Q32.09,6.83 32.09,8.44 Z'/><path d='M78.5,7.07 Q81.91,2.68 87.37,3.63 Q92.15,5.4 92.15,7.07 Z'/><path d='M14.91,8.95 Q16.39,4.33 18.76,5.34 Q20.84,7.23 20.84,8.95 Z'/><path d='M148.61,6.48 Q151.71,.38 156.66,1.81 Q160.99,4.46 160.99,6.48 Z'/><path d='M-11.39,6.48 Q-8.29,.38 -3.34,1.81 Q.99,4.46 .99,6.48 Z'/><path d='M76.46,7.49 Q78.46,2.5 81.65,3.61 Q84.45,5.69 84.45,7.49 Z'/></g><path d='M0,6.52 L4,7.15 L8,7.61 L12,7.88 L16,7.96 L20,7.89 L24,7.69 L28,7.41 L32,7.08 L36,6.76 L40,6.48 L44,6.28 L48,6.17 L52,6.16 L56,6.23 L60,6.35 L64,6.5 L68,6.63 L72,6.7 L76,6.67 L80,6.52 L84,6.21 L88,5.75 L92,5.15 L96,4.44 L100,3.65 L104,2.84 L108,2.06 L112,1.37 L116,.83 L120,.48 L124,.36 L128,.47 L132,.81 L136,1.37 L140,2.11 L144,2.97 L148,3.9 L152,4.85 L156,5.73 L160,6.52 L160,34 L0,34 Z' fill='url(%23sg)'/><path d='M0,6.52 L4,7.15 L8,7.61 L12,7.88 L16,7.96 L20,7.89 L24,7.69 L28,7.41 L32,7.08 L36,6.76 L40,6.48 L44,6.28 L48,6.17 L52,6.16 L56,6.23 L60,6.35 L64,6.5 L68,6.63 L72,6.7 L76,6.67 L80,6.52 L84,6.21 L88,5.75 L92,5.15 L96,4.44 L100,3.65 L104,2.84 L108,2.06 L112,1.37 L116,.83 L120,.48 L124,.36 L128,.47 L132,.81 L136,1.37 L140,2.11 L144,2.97 L148,3.9 L152,4.85 L156,5.73 L160,6.52' fill='none' stroke='%234a4f7e' stroke-opacity='.45' stroke-width='1.1'/><g fill='%23394069' fill-opacity='.22'><ellipse cx='72.34' cy='18.3' rx='15.38' ry='3.38'/><ellipse cx='150.06' cy='19.06' rx='17.81' ry='3.92'/><ellipse cx='-9.94' cy='19.06' rx='17.81' ry='3.92'/><ellipse cx='101.71' cy='31.18' rx='14.49' ry='3.19'/><ellipse cx='85.05' cy='30.36' rx='33.31' ry='7.33'/><ellipse cx='128.07' cy='6.98' rx='14.78' ry='3.25'/><ellipse cx='103.58' cy='30.45' rx='14.37' ry='3.16'/><ellipse cx='23.63' cy='31.9' rx='20.43' ry='4.49'/><ellipse cx='46.84' cy='31.38' rx='22.39' ry='4.92'/><ellipse cx='74.49' cy='12.1' rx='24.05' ry='5.29'/></g><g fill='%2317193a' fill-opacity='.72'><ellipse cx='129.65' cy='13.51' rx='7.78' ry='2.25'/><ellipse cx='26.35' cy='18.73' rx='10.48' ry='3.52'/><ellipse cx='23.68' cy='21.36' rx='6.9' ry='1.95'/><ellipse cx='104.9' cy='9.92' rx='7.34' ry='2.05'/><ellipse cx='124.81' cy='13.47' rx='9.09' ry='2.48'/><ellipse cx='85.21' cy='22.52' rx='9.29' ry='2.67'/><ellipse cx='130.31' cy='22.48' rx='7.84' ry='2.25'/></g><path d='M121.88,13.51 A7.78,2.25 0 0 1 137.43,13.51' fill='none' stroke='%234f548a' stroke-opacity='.4' stroke-width='.9'/><path d='M15.86,18.73 A10.48,3.52 0 0 1 36.83,18.73' fill='none' stroke='%234f548a' stroke-opacity='.4' stroke-width='.9'/><path d='M16.78,21.36 A6.9,1.95 0 0 1 30.59,21.36' fill='none' stroke='%234f548a' stroke-opacity='.4' stroke-width='.9'/><path d='M97.56,9.92 A7.34,2.05 0 0 1 112.25,9.92' fill='none' stroke='%234f548a' stroke-opacity='.4' stroke-width='.9'/><path d='M115.72,13.47 A9.09,2.48 0 0 1 133.91,13.47' fill='none' stroke='%234f548a' stroke-opacity='.4' stroke-width='.9'/><path d='M75.93,22.52 A9.29,2.67 0 0 1 94.5,22.52' fill='none' stroke='%234f548a' stroke-opacity='.4' stroke-width='.9'/><path d='M122.47,22.48 A7.84,2.25 0 0 1 138.16,22.48' fill='none' stroke='%234f548a' stroke-opacity='.4' stroke-width='.9'/><g fill='%231d1f3e' fill-opacity='.34'><ellipse cx='84.97' cy='16.48' rx='4.05' ry='1.21'/><ellipse cx='14.93' cy='20.67' rx='6.44' ry='1.93'/><ellipse cx='156.97' cy='22.44' rx='6.45' ry='1.93'/><ellipse cx='-3.03' cy='22.44' rx='6.45' ry='1.93'/><ellipse cx='72.56' cy='17.59' rx='4.57' ry='1.37'/><ellipse cx='108.46' cy='33.47' rx='3.8' ry='1.14'/><ellipse cx='75.45' cy='14.35' rx='4.54' ry='1.36'/><ellipse cx='57.42' cy='11.42' rx='5.6' ry='1.68'/><ellipse cx='124.25' cy='3.59' rx='5.11' ry='1.53'/><ellipse cx='121.69' cy='6.04' rx='3.82' ry='1.15'/><ellipse cx='40.38' cy='26.04' rx='3.37' ry='1.01'/><ellipse cx='153.67' cy='24.45' rx='7.5' ry='2.25'/><ellipse cx='-6.33' cy='24.45' rx='7.5' ry='2.25'/><ellipse cx='30.26' cy='28.28' rx='5.31' ry='1.59'/><ellipse cx='101.36' cy='7.7' rx='5.12' ry='1.54'/><ellipse cx='8.67' cy='29.54' rx='3.7' ry='1.11'/><ellipse cx='65.98' cy='10.77' rx='3.42' ry='1.03'/><ellipse cx='143.36' cy='15.53' rx='6.45' ry='1.93'/><ellipse cx='155.62' cy='18.98' rx='3.39' ry='1.02'/><ellipse cx='30.5' cy='32.3' rx='6.15' ry='1.85'/><ellipse cx='2.53' cy='18.38' rx='7.03' ry='2.11'/><ellipse cx='162.53' cy='18.38' rx='7.03' ry='2.11'/><ellipse cx='141.58' cy='5.75' rx='7.74' ry='2.32'/><ellipse cx='81.29' cy='10.14' rx='5.8' ry='1.74'/><ellipse cx='125.34' cy='19.83' rx='4.71' ry='1.41'/><ellipse cx='105.75' cy='28.53' rx='5.84' ry='1.75'/><ellipse cx='88.05' cy='26.25' rx='4' ry='1.2'/><ellipse cx='96.78' cy='20.45' rx='8.08' ry='2.42'/><ellipse cx='17.45' cy='11.08' rx='3.51' ry='1.05'/></g><g fill='%23434878' fill-opacity='.46'><ellipse cx='9.74' cy='28.92' rx='.95' ry='.69'/><ellipse cx='27.61' cy='32.85' rx='.88' ry='.63'/><ellipse cx='35.38' cy='10.18' rx='.87' ry='.62'/><ellipse cx='104.29' cy='8.9' rx='1.11' ry='.8'/><ellipse cx='32.33' cy='20.9' rx='1.01' ry='.73'/><ellipse cx='96.23' cy='7.29' rx='1.17' ry='.85'/><ellipse cx='131' cy='27.8' rx='1.1' ry='.79'/><ellipse cx='156.47' cy='15.56' rx='.82' ry='.59'/><ellipse cx='85.02' cy='12.69' rx='1.4' ry='1'/><ellipse cx='54.5' cy='22.39' rx='1.25' ry='.9'/><ellipse cx='90.58' cy='28.31' rx='.8' ry='.57'/><ellipse cx='101.32' cy='7.32' rx='.6' ry='.43'/><ellipse cx='54.3' cy='28.63' rx='.53' ry='.38'/><ellipse cx='44.08' cy='12.24' rx='.57' ry='.41'/></g><g fill='%23141730' fill-opacity='.55'><ellipse cx='64.56' cy='11.16' rx='1.43' ry='1.03'/><ellipse cx='5.92' cy='13.63' rx='1.43' ry='1.03'/><ellipse cx='2.93' cy='25.17' rx='1.27' ry='.91'/><ellipse cx='19.16' cy='10.65' rx='1.21' ry='.87'/><ellipse cx='156.94' cy='25.54' rx='1.06' ry='.76'/><ellipse cx='104.41' cy='23.68' rx='1.29' ry='.93'/><ellipse cx='105.95' cy='16.39' rx='.93' ry='.67'/><ellipse cx='89.06' cy='12.59' rx='.97' ry='.7'/><ellipse cx='120.43' cy='15.9' rx='.59' ry='.42'/><ellipse cx='19.53' cy='14.08' rx='.72' ry='.51'/><ellipse cx='98.48' cy='9.62' rx='.81' ry='.58'/><ellipse cx='18.47' cy='22.33' rx='.56' ry='.4'/></g></svg>");background-size:160px 34px;background-repeat:repeat-x}
/* 2 FAR RIDGE 224x26. The 16px is a measured value: at 10px the ridge peaked 27px above the card
   floor while the ground tile's own top line sits at 27.5px, so NOT ONE PIXEL OF IT SHOWED. At 16
   the peak is 33px, which is 5.5px of it standing over the ground. The ridge is near black
   (#23274b over #1b1f3e) so it costs the brightness ceiling nothing where it runs under the stat
   row */
body.tab-usage[data-theme="space"] .th-floor > i:nth-child(2){
  left:0;right:0;bottom:16px;height:26px;z-index:1;
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='224' height='26' viewBox='0 0 224 26'><path d='M0,26 L0,12.06 L8,12.84 L16,11.8 L24,11.77 L32,11.52 L40,11.68 L48,12.57 L56,12.93 L64,14.47 L72,14.03 L80,12.19 L88,9.84 L96,8.14 L104,6.69 L112,5.96 L120,5.22 L128,5.81 L136,6.34 L144,6.73 L152,6.04 L160,5.94 L168,4.2 L176,4.05 L184,3.82 L192,5.95 L200,7.17 L208,9.27 L216,11.55 L224,12.91 L224,26 Z' fill='%2323274b' fill-opacity='1'/><path d='M0,26 L0,17.59 L8,17.54 L16,16.53 L24,17.47 L32,17.76 L40,17.96 L48,17.24 L56,14.59 L64,12.37 L72,12.1 L80,13.42 L88,12.98 L96,11.77 L104,12 L112,12.94 L120,14.4 L128,16.39 L136,17.79 L144,16.81 L152,16.89 L160,16.96 L168,19.02 L176,18.31 L184,16.28 L192,12.86 L200,12.51 L208,13.39 L216,12.91 L224,13 L224,26 Z' fill='%231b1f3e' fill-opacity='1'/></svg>");background-size:224px 26px;background-repeat:repeat-x}
/* 3 UNUSED. Three layers are enough for the land to stand up */
body.tab-usage[data-theme="space"] .th-floor > i:nth-child(3){display:none}
/* 4 BASE DOME at the left end, 72x26. At -10px the card's own corner radius (15) eats the dome's
   left side and leaves nothing but the lit sliver. At 4px the dome's body begins at x8, clear of
   the corner */
body.tab-usage[data-theme="space"] .th-floor > i:nth-child(4){
  left:4px;bottom:2px;width:72px;height:26px;z-index:4;
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='72' height='26' viewBox='0 0 72 26'><ellipse cx='36' cy='25' rx='34' ry='3.4' fill='%230d0f22' fill-opacity='.55'/><path d='M6,26 L6,17 A17,15 0 0 1 40,17 L40,26 Z' fill='%232b2f58'/><path d='M6,17 A17,15 0 0 1 23,2 L23,26 L6,26 Z' fill='%233b4170' fill-opacity='.9'/><path d='M7.4,18.5 A16,14 0 0 1 20,3.2' fill='none' stroke='%236b71a4' stroke-opacity='.5' stroke-width='1'/><rect x='40' y='14' width='13' height='12' fill='%23232750'/><rect x='40' y='14' width='5' height='12' fill='%23343a66' fill-opacity='.85'/><path d='M53,26 L53,19 L61,16 L61,26 Z' fill='%231d2044'/><g fill='%23ffd48a' fill-opacity='.72'><rect x='44.4' y='17.6' width='2' height='2'/><rect x='48.2' y='17.6' width='1.8' height='2'/></g><rect x='0' y='24' width='72' height='2' fill='%2317193a' fill-opacity='.6'/></svg>");background-size:72px 26px}
/* 5 DISH MOUNT at the right end, 76x24 */
body.tab-usage[data-theme="space"] .th-floor > i:nth-child(5){
  right:4px;bottom:2px;width:76px;height:24px;z-index:4;
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='76' height='24' viewBox='0 0 76 24'><ellipse cx='36' cy='23' rx='33' ry='3' fill='%230d0f22' fill-opacity='.5'/><path d='M30,24 L34,8 L37,8 L35,24 Z' fill='%232f3460'/><path d='M46,24 L41,10 L43,10 L50,24 Z' fill='%23272b52'/><path d='M20,24 L28,12 L30,13 L24,24 Z' fill='%23272b52'/><ellipse cx='34' cy='23.4' rx='13' ry='2.4' fill='%231a1d3c'/><rect x='56' y='15' width='14' height='9' fill='%23232750'/><rect x='56' y='15' width='14' height='1.4' fill='%234a4f7e' fill-opacity='.45'/></svg>");background-size:76px 24px}
/* 6 THE TURNING DISH, 26x15. It is the only thing that moves down here AND IT DOES NOT BLINK: on
   a panel full of readings a blinking light reads as a reading. It turns over once in 52 seconds */
body.tab-usage[data-theme="space"] .th-floor > i:nth-child(6){
  right:32.5px;bottom:13px;width:26px;height:15px;z-index:5;transform-origin:50% 96%;
  background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='26' height='15' viewBox='0 0 26 15'><path d='M1.6,9.4 A12.6,8.6 0 0 1 24.4,9.4 Z' fill='%236d73a4'/><path d='M3.4,9.1 A10.8,7.2 0 0 1 22.6,9.1 Z' fill='%237e84b4' fill-opacity='.9'/><path d='M1.6,9.4 A12.6,8.6 0 0 1 13,1.1 L13,9.4 Z' fill='%238f95c4' fill-opacity='.55'/><path d='M13,9.4 L13,14.4' stroke='%232f3460' stroke-width='1.6'/><circle cx='13' cy='7.4' r='1.2' fill='%232b2f58'/><path d='M13,7.4 L13,2.2' stroke='%235a6094' stroke-opacity='.7' stroke-width='.8'/></svg>");background-size:26px 15px;
  animation:th-space-dish 52s ease-in-out infinite alternate}
@keyframes th-space-dish{from{transform:scaleX(1)}to{transform:scaleX(.42)}}

/* 5 THE RING IS AN ORBIT. The track is broken into dashes and one point of light runs OUTSIDE the
   arc, so it reads as a satellite rather than as a marker on the gauge */
body.tab-usage[data-theme="space"] .rtrack{stroke-dasharray:2 5;stroke:rgba(190,196,245,.34)}
body.tab-usage[data-theme="space"] .th-orbit{
  display:block;position:absolute;inset:0;animation:th-space-orbit 26s linear infinite}
body.tab-usage[data-theme="space"] .th-orbit::after{
  content:'';position:absolute;left:50%;top:1px;width:4px;height:4px;margin-left:-2px;
  border-radius:50%;background:#e8e2ff;box-shadow:0 0 7px 2px rgba(190,160,255,.70)}
@keyframes th-space-orbit{to{transform:rotate(360deg)}}

/* 6 EIGHT GRAINS OF ICE. All of them linear (header, 6) */
body[data-theme="space"] .th-motes > i{
  width:var(--s,2px);height:var(--s,2px);border-radius:50%;
  background:radial-gradient(circle at 50% 50%,#ffffff 0 28%,#d7dcff 56%,rgba(170,180,240,0) 100%);
  box-shadow:0 0 6px 1px rgba(190,200,255,.26)}
body[data-theme="space"] .th-motes > i:nth-child(1){--s:3px;left:6px;top:60px;animation:th-space-fall 188s linear infinite}
body[data-theme="space"] .th-motes > i:nth-child(2){--s:2px;left:4px;top:-40px;animation:th-space-fall 243s linear -90s infinite}
body[data-theme="space"] .th-motes > i:nth-child(3){--s:2.5px;left:9px;top:-150px;animation:th-space-fall 211s linear -140s infinite}
body[data-theme="space"] .th-motes > i:nth-child(4){--s:1.5px;left:5px;top:150px;animation:th-space-fall 266s linear -30s infinite}
body[data-theme="space"] .th-motes > i:nth-child(5){--s:3px;right:5px;bottom:40px;animation:th-space-rise 199s linear infinite}
body[data-theme="space"] .th-motes > i:nth-child(6){--s:2px;right:8px;bottom:-60px;animation:th-space-rise 254s linear -120s infinite}
body[data-theme="space"] .th-motes > i:nth-child(7){--s:2.5px;right:4px;bottom:-160px;animation:th-space-rise 222s linear -60s infinite}
body[data-theme="space"] .th-motes > i:nth-child(8){--s:1.5px;right:10px;bottom:120px;animation:th-space-rise 277s linear -200s infinite}
/* The brightness rising and falling is tumbling ice catching the light, not a star twinkling */
@keyframes th-space-fall{
  0%{transform:translate(0,0);opacity:0}
  6%{opacity:.70}18%{opacity:.18}31%{opacity:.86}44%{opacity:.24}
  57%{opacity:.62}70%{opacity:.16}84%{opacity:.52}
  100%{transform:translate(5px,520px);opacity:0}}
@keyframes th-space-rise{
  0%{transform:translate(0,0);opacity:0}
  7%{opacity:.58}21%{opacity:.14}35%{opacity:.80}49%{opacity:.22}
  62%{opacity:.66}76%{opacity:.18}88%{opacity:.46}
  100%{transform:translate(-5px,-520px);opacity:0}}

/* 7 THE BOARD: take the line away and give it a surface. It is glass */
body[data-theme="space"] .tabs{border-color:transparent;position:relative;isolation:isolate;background:transparent}
body.tab-usage[data-theme="space"] .inner{border-color:transparent}
body.tab-usage[data-theme="space"] .inner::before{
  content:"";position:absolute;inset:-3px;z-index:-1;border-radius:15px;pointer-events:none;
  background:
    var(--sp-dither),
    radial-gradient(ellipse 46% 26% at 16% 1%,rgba(1,2,10,.62),transparent 72%),
    radial-gradient(ellipse 34% 20% at 56% -2%,rgba(1,2,10,.54),transparent 72%),
    radial-gradient(ellipse 38% 23% at 90% 2%,rgba(1,2,10,.48),transparent 74%),
    radial-gradient(ellipse 26% 30% at 74% 96%,rgba(1,2,10,.40),transparent 76%),
    linear-gradient(180deg,rgba(206,214,255,.085) 0 1.5px,transparent 1.5px),
    radial-gradient(ellipse 58% 42% at 7% 3%,rgba(186,196,255,.10),transparent 72%),
    linear-gradient(152deg,rgba(18,22,52,.26) 0%,rgba(4,6,20,.66) 100%);
  /* THE EDGE. Four shadows and a 2px ramp, no new colour. The idiom is the one the forest
     measured and only the values are this board's. An outer shadow is eaten by the mask, so the
     bottom line is written as an inset (forest, measured 2026-12-03) */
  box-shadow:inset 0 -2px 0 rgba(0,0,0,.55),
    inset 0 1px 0 rgba(206,214,255,.14),
    inset 0 0 30px 10px rgba(2,4,14,.46);
  -webkit-mask:linear-gradient(90deg,transparent 0,#000 2px,#000 calc(100% - 2px),transparent 100%),
    linear-gradient(180deg,transparent 0,#000 2px,#000 calc(100% - 2px),transparent 100%);
  -webkit-mask-composite:source-in;
  mask:linear-gradient(90deg,transparent 0,#000 2px,#000 calc(100% - 2px),transparent 100%),
    linear-gradient(180deg,transparent 0,#000 2px,#000 calc(100% - 2px),transparent 100%);
  mask-composite:intersect}
body[data-theme="space"] .tabs::before{
  content:"";position:absolute;inset:-2px;z-index:-1;border-radius:12px;pointer-events:none;
  background:
    radial-gradient(ellipse 40% 150% at 8% 0%,rgba(196,206,255,.07),transparent 72%),
    radial-gradient(ellipse 34% 120% at 78% 100%,rgba(1,2,10,.46),transparent 76%),
    linear-gradient(180deg,rgba(206,214,255,.075) 0 1.5px,transparent 1.5px),
    linear-gradient(156deg,rgba(18,22,52,.26) 0%,rgba(3,5,16,.64) 100%);
  box-shadow:0 3px 12px rgba(0,0,0,.42),inset 0 0 16px 5px rgba(2,4,14,.40);
  -webkit-mask:linear-gradient(90deg,transparent 0,#000 12px,#000 calc(100% - 12px),transparent 100%),
    linear-gradient(180deg,transparent 0,#000 3px,#000 calc(100% - 7px),transparent 100%);
  -webkit-mask-composite:source-in;
  mask:linear-gradient(90deg,transparent 0,#000 12px,#000 calc(100% - 12px),transparent 100%),
    linear-gradient(180deg,transparent 0,#000 3px,#000 calc(100% - 7px),transparent 100%);
  mask-composite:intersect}
/* THE STAT ROW HOLDS ITS SURFACE DOWN TO ITS OWN FLOOR, ending on the same line as the board's
   bottom ramp */
body.tab-usage[data-theme="space"] .stats{
  background:linear-gradient(180deg,rgba(2,4,14,.32) 0%,rgba(2,4,14,.20) 100%)}
body.tab-usage[data-theme="space"] .stat + .stat{box-shadow:inset 1px 0 0 rgba(255,255,255,.06)}
body.tab-usage[data-theme="space"] .wk-more{background:rgba(255,255,255,.09)}

/* 8 A NARROW SIDEBAR. Turn the dome, the mount and the dish off, pull the side bands in to 16px,
   and take the swimmer off too: the card is 150px wide down here and a 43px crab is 29% of it.
   What reads as a figure crossing a sky at 250px reads as an object filling the panel at 150 */
@media (max-width:232px){
  body.tab-usage[data-theme="space"] .th-scene > i:nth-child(2){display:none}
  body.tab-usage[data-theme="space"] .th-floor > i:nth-child(4),
  body.tab-usage[data-theme="space"] .th-floor > i:nth-child(5),
  body.tab-usage[data-theme="space"] .th-floor > i:nth-child(6){display:none}
  body[data-theme="space"] .th-frame > i:nth-child(6),
  body[data-theme="space"] .th-frame > i:nth-child(7),
  body[data-theme="space"] .th-frame > i:nth-child(8),
  body[data-theme="space"] .th-frame > i:nth-child(9),
  body[data-theme="space"] .th-frame > i:nth-child(10),
  body[data-theme="space"] .th-frame > i:nth-child(11){width:16px}
  body[data-theme="space"] .th-frame > i:nth-child(9)::before,
  body[data-theme="space"] .th-frame > i:nth-child(10)::before,
  body[data-theme="space"] .th-frame > i:nth-child(11)::before{background-position:right 0 top 0}
}
/* 9 THE SHELF CELL. It is drawn whatever the reader has on, so it sits outside the scopes above.
   THE CELL IS 48x34 BUT THE SCENE IS DRAWN AT 250x598 (styles.js nails .th-chip::before to that
   background-size). What the cell shows is therefore THE TOP LEFT 48x34 CORNER of the scene, and
   the panel's own star tiles cannot be reused: the background-size each tile carried is
   overwritten and one dot fills the whole cell. That is why a separate 250x598 SVG is baked with
   52 stars planted only inside the 48x34 a cell can see (space-sky.py, chip_stars). 2.2KB.
   No dither: a 48px cell has no ramp long enough to band */
.th-chip[data-th="space"]{--card:#10132c;--th-scene:
  url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='250' height='598' viewBox='0 0 250 598'><g fill='%23cfd5ff' fill-opacity='.72'><circle cx='10.17' cy='8.25' r='.54'/><circle cx='18.34' cy='31.67' r='.62'/><circle cx='12.34' cy='21.47' r='.63'/><circle cx='28.69' cy='25.5' r='.58'/><circle cx='38.12' cy='11.11' r='.56'/><circle cx='9.6' cy='7.03' r='.52'/><circle cx='2.56' cy='6.62' r='.63'/><circle cx='20' cy='24.07' r='.53'/><circle cx='16.32' cy='14.87' r='.57'/><circle cx='22.52' cy='3.91' r='.56'/><circle cx='29.5' cy='3.76' r='.5'/><circle cx='29.94' cy='7.22' r='.56'/><circle cx='.94' cy='11.3' r='.59'/><circle cx='3.99' cy='16.13' r='.53'/><circle cx='39.33' cy='12.9' r='.63'/><circle cx='1.47' cy='16.26' r='.52'/><circle cx='9.41' cy='13.69' r='.53'/><circle cx='3.66' cy='32.31' r='.55'/></g><g fill='%239aa2d8' fill-opacity='.5'><circle cx='15.4' cy='29.21' r='.44'/><circle cx='19.25' cy='31.77' r='.36'/><circle cx='30.35' cy='30.54' r='.42'/><circle cx='.55' cy='32.77' r='.47'/><circle cx='24.29' cy='11.1' r='.35'/><circle cx='33.91' cy='9.64' r='.45'/><circle cx='33.95' cy='21.38' r='.38'/><circle cx='11.14' cy='28.26' r='.41'/><circle cx='45.41' cy='1.4' r='.35'/><circle cx='2.05' cy='17.28' r='.42'/><circle cx='4.43' cy='6.94' r='.35'/><circle cx='3.04' cy='24.61' r='.39'/><circle cx='28.31' cy='26.82' r='.45'/><circle cx='4.07' cy='16.11' r='.41'/><circle cx='31.71' cy='29.71' r='.37'/><circle cx='27.44' cy='7.39' r='.43'/><circle cx='29.62' cy='17.06' r='.46'/><circle cx='42.47' cy='26.23' r='.45'/></g><g fill='%23eef0ff' fill-opacity='.72'><circle cx='13.12' cy='33.63' r='.7'/><circle cx='8.4' cy='21.86' r='.66'/><circle cx='13.02' cy='12.15' r='.7'/><circle cx='16.5' cy='28.55' r='.7'/><circle cx='36.5' cy='4.35' r='.73'/><circle cx='47.37' cy='32.56' r='.68'/><circle cx='28.74' cy='8.94' r='.75'/><circle cx='29.21' cy='13.87' r='.72'/><circle cx='36.89' cy='24.85' r='.68'/><circle cx='16.22' cy='29.46' r='.71'/><circle cx='34.21' cy='33.18' r='.73'/><circle cx='39.04' cy='20.35' r='.68'/><circle cx='6.25' cy='21.67' r='.67'/><circle cx='5.86' cy='16.6' r='.74'/><circle cx='39.05' cy='22.94' r='.72'/><circle cx='15.9' cy='30.45' r='.71'/></g></svg>"),
  radial-gradient(ellipse 60% 26% at 10% 4%,rgba(126,84,200,.50),transparent 72%),
  radial-gradient(ellipse 40% 18% at 90% 2%,rgba(40,86,166,.40),transparent 74%),
  linear-gradient(180deg,rgba(16,19,44,0) 0%,rgba(4,6,18,.5) 100%)}

`
};
