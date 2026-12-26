// Nest One xonadonlari: nestone.uz rejalari bo'yicha mebel va xonalar (koordinatalar reja pikselida).
// devor/deraza/pol to'rtburchaklari nest-plans.json da. tile/balcony - pol turi; qolgani - archa parket.
// item: [tur, x0, y0, x1, y1, tomon?]  tomon: n|s|e|w (suyanchiq / bosh tomoni)
const K = (s) => s.trim().split(';').filter((r) => r.trim()).map((r) => { const [t, ...a] = r.trim().split(/\s+/); const o = [t]; for (const v of a) o.push(Number.isNaN(+v) ? v : +v); return o; });
const Q = (s) => s.trim().split(';').map((r) => r.trim().split(/\s+/).map(Number));
const L = (s) => s.split(';').map((r) => { const [x, y, ...n] = r.trim().split(/\s+/); return [+x, +y, n.join(' ')]; });

export const APTS = {
  n1: { name: 'Nest+1', entry: [185, 1120, 'n'], tile: Q('113 561 240 945; 30 965 262 1170; 265 965 445 1185'),
    rooms: L('200 440 Mehmonxona 16.74 m²; 175 760 Oshxona 5.56 m²; 385 800 Yotoq joyi 7.10 m²; 185 1045 Dahliz 3.33 m²; 375 1075 Hammom 3.98 m²'),
    items: K(`wood 30 30 90 200; arm 95 75 180 165 n; rwood 177 66 214 100; rug 130 140 412 400 round; rwood 233 201 330 295; rwhite 228 262 300 326;
      sofa 340 75 480 170 n; sofa 415 90 492 370 e; rwood 448 67 478 97; rwhite 482 63 510 122; tv 93 205 130 455 w; rwood 480 368 510 397; rwhite 450 398 510 430;
      tablew 270 458 410 545; chair 232 475 268 525 w; chair 285 425 338 458 n; chair 343 425 398 458 n; chair 410 475 440 525 e; wood 482 448 515 540;
      counter 30 627 100 945; hob 70 875 98 945; sink 72 730 98 775; shaft 30 555 98 613; bed 297 562 505 728 e; night 478 728 512 772; ward 265 878 505 945;
      ward 30 965 105 1170; basin 265 968 420 1028; shower 435 968 515 1118; wc 365 1120 412 1180 s; cab 268 1155 338 1182; shaft 446 1128 515 1212`) },
  n2c: { name: 'Nest+2', entry: [445, 190, 's'], tile: Q('115 130 345 355; 347 138 582 352; 598 160 800 375'),
    rooms: L('200 250 Hammom 4.18 m²; 445 265 Dahliz 3.15 m²; 680 280 Oshxona 4.51 m²; 410 565 Mehmonxona 17.32 m²; 200 770 Yotoqxona 11.24 m²'),
    items: K(`shower 15 197 115 355; wc 172 132 216 197 n; basin 122 287 330 355; ward 516 140 578 232; counter 798 196 845 420; counter 598 345 800 420; hob 770 200 798 275; sink 690 356 752 376;
      fridge 600 97 695 175; cab 698 97 757 173; shaft 768 95 845 183; shaft 592 433 843 498; shaft 0 70 125 180; tablew 492 365 580 542 dark;
      chair 518 330 575 365 n; chair 448 398 488 455 w; chair 448 462 488 515 w; chair 518 542 575 572 s; tv 580 510 843 542 n; rwhite 706 545 744 583; arm 748 555 838 645 n;
      rug 452 617 842 873; sofa 365 648 460 838 w; sofa 563 853 828 945 s; glasst 547 708 717 746; glasst 588 747 758 782; rwood 393 630 432 668; rwood 613 835 650 872;
      night 13 390 50 425; bed 13 433 230 612 w; night 13 622 50 662; ward 63 675 140 990; wood 270 710 328 835; screen 320 528 330 645 w`) },
  n2: { name: 'Nest+2 Comfort', entry: [415, 985, 'n'], tile: Q('352 802 475 1030; 490 800 702 980'), balcony: Q('20 5 330 155'),
    rooms: L('175 75 Balkon 4.35 m²; 470 300 Mehmonxona 15.93 m²; 560 575 Oshxona 4.36 m²; 220 620 Ota-ona xonasi 14.06 m²; 210 780 Bolalar xonasi 8.81 m²; 415 880 Dahliz 6.88 m²; 575 910 Hammom 4.13 m²'),
    items: K(`rail 20 5 330 12; rail 20 5 27 155; rwhite 392 42 428 78; arm 430 30 497 95 n; arm 502 30 567 95 n; rwhite 575 42 611 78; sofa 615 52 698 262 e; wood 613 252 678 290; rug 405 80 620 300 round;
      rwhite 484 146 565 228; rwood 476 203 540 256; tv 352 137 383 368 w; wood 352 368 383 485; rtable 496 346 630 428; chair 498 325 555 362 n; chair 570 325 620 362 n; chair 500 412 555 448 s; chair 570 412 625 448 s; cab 672 325 703 450;
      fridge 634 503 703 572; counter 668 573 703 722; counter 492 662 668 722; hob 495 664 558 688; sink 574 668 622 688; shaft 497 735 703 787;
      ward 62 202 125 305; night 72 308 124 360; bed 62 362 268 535 w; night 72 540 124 590; cab 298 202 340 295; cab 320 298 340 550; ward 20 592 82 697;
      cab 22 718 82 822; chair 82 742 127 802 w; ward 22 825 82 978; bed 150 850 272 1040 s; cab 302 852 340 878; ward 302 892 348 1027;
      basin 490 802 633 868; wood 633 800 702 840; wc 646 925 685 978 s; shower 490 955 608 1040; shaft 50 995 112 1065; shaft 642 995 702 1068`) },
  n3: { name: 'Nest+3', entry: [140, 1100, 'e'], tile: Q('215 655 330 1190; 107 1025 330 1190; 12 1210 252 1392'),
    rooms: L('335 440 Mehmonxona 20.40 m²; 695 540 Oshxona 9.52 m²; 472 800 Bolalar xonasi 10.91 m²; 465 1000 Ota-ona xonasi 12.27 m²; 190 1100 Xoll 9.23 m²; 125 1310 Hammom 4.65 m²'),
    items: K(`arm 258 42 345 125 n; rwhite 344 58 383 98; sofa 440 52 572 140 n; sofa 488 138 572 312 e; wood 586 45 620 165; rug 290 105 490 335 round; rwhite 372 166 428 222; rwood 348 196 428 274;
      tv 215 100 255 320 w; wood 215 322 255 458; tablew 411 392 556 458; chair 415 343 475 390 n; chair 482 343 545 390 n; chair 415 460 475 502 s; chair 482 460 545 502 s; wood 556 392 586 458;
      counter 646 402 786 458; hob 648 430 706 456; fridge 508 590 578 652; counter 580 597 786 652; sink 640 600 688 625; shaft 340 604 497 652;
      ward 348 666 496 720; cab 497 668 566 720; wood 566 665 766 712; screen 690 680 720 692 n; chair 585 715 642 752 n; bed 572 825 766 925 w;
      ward 348 878 560 937; rug 556 965 736 1085; bed 582 1003 710 1192 s; night 542 1157 576 1190; night 712 1157 747 1190; cab 411 1142 511 1190; chair 420 1098 490 1140 n; ward 333 1068 400 1190; wood 575 938 712 945;
      shower 15 1237 93 1385; basin 198 1218 250 1380; wc 132 1345 168 1385 s`) },
  n3c: { name: 'Nest+3 Comfort', entry: [305, 840, 'n'], tile: Q('48 608 238 868; 242 608 630 712; 250 712 415 868; 418 712 705 868; 712 712 905 890'),
    rooms: L('230 372 Mehmonxona 24.07 m²; 460 335 Bolalar xonasi 12.19 m²; 495 530 Bolalar xonasi 6.50 m²; 770 445 Ota-ona xonasi 19.24 m²; 508 655 Xoll 8.30 m²; 150 730 Oshxona 7.16 m²; 490 790 Hammom 4.74 m²; 805 835 Ota-ona hammomi 4.80 m²'),
    items: K(`cab 15 20 45 145; sofa 108 33 266 108 n; rwhite 308 40 346 78; rwhite 298 80 335 118; sofa 275 122 352 295 e; rug 97 97 355 338; glasst 171 147 214 282; tv 45 148 73 408 w; wood 15 412 52 483; cab 52 412 95 483;
      tablew 165 395 243 550 dark; chair 128 420 163 465 w; chair 128 482 163 532 w; chair 245 420 282 465 e; chair 245 482 282 532 e; cab 335 425 357 580;
      shaft 43 490 95 600; shaft 42 837 95 898; wood 16 620 45 830; counter 45 620 68 830; hob 46 625 68 672; fridge 105 835 175 897; cab 178 845 233 870; wood 178 872 233 897;
      sofa 372 35 485 105 n; ward 563 18 616 145; night 562 150 592 187; bed 436 203 592 272 e; night 562 278 592 302; rwhite 368 108 402 145; screen 365 172 373 268 w; cab 550 307 593 395; chair 517 335 550 385 e;
      cab 368 413 425 505; chair 425 435 448 485 w; wood 368 505 400 600; cab 575 412 630 600;
      cab 638 167 672 537; screen 652 275 668 380 w; bed 732 250 898 390 e; wood 868 215 908 250; wood 868 392 908 425; cab 760 502 855 540; pouf 750 595 803 648; ward 855 542 905 702; shaft 863 505 905 532;
      basin 425 712 532 762; wc 463 830 500 878 s; shower 632 713 702 815; shaft 548 825 592 898; shaft 637 825 690 898;
      wc 712 727 755 762 w; shower 712 795 775 895; basin 866 725 905 890`) },
  n4: { name: 'Nest+4', entry: [685, 955, 'n'], tile: Q('470 540 697 1000; 697 835 877 1000; 590 190 877 530; 710 545 877 830; 420 1030 590 1155'), balcony: Q('610 5 877 170'),
    rooms: L('478 345 Mehmonxona 21.79 m²; 730 410 Oshxona 9.24 m²; 278 540 Bolalar xonasi 10.55 m²; 272 757 Bolalar xonasi 10.12 m²; 428 962 Ota-ona xonasi 14.30 m²; 594 727 Xoll 12.19 m²; 766 720 Hammom 3.99 m²; 503 1068 Ota-ona hammomi 2.72 m²; 730 60 Balkon 4.46 m²'),
    items: K(`rail 610 5 877 12; rail 870 5 877 170; cab 70 25 108 390; sofa 128 48 375 130 n; sofa 295 130 375 282 e; rug 120 130 310 300; rwhite 165 157 260 255; rwhite 110 345 152 386; sofa 154 340 233 388 s; rwhite 235 345 275 386;
      tablew 435 70 520 248 dark; chair 400 80 432 130 w; chair 400 135 432 185 w; chair 400 190 432 240 w; chair 522 80 548 130 e; chair 522 135 548 185 e; chair 522 190 548 240 e;
      rtable 610 225 710 352; chair 600 240 625 285 w; chair 600 290 625 340 w; chair 695 240 718 285 e; chair 695 290 718 340 e; counter 820 192 878 448; hob 822 195 848 255; sink 825 320 848 375; fridge 715 468 780 525; cab 782 470 808 525;
      shaft 820 460 877 580; shaft 820 595 877 665;
      cab 72 402 190 450; chair 88 448 148 495 w; bed 192 398 378 480 w; ward 52 590 272 648; cab 272 590 365 648; screen 285 612 350 622 n;
      wood 155 660 355 700; arm 58 675 130 745 w; bed 152 805 345 885 w; ward 35 830 150 888; ward 347 830 458 888;
      night 65 905 102 940; wood 262 905 300 940; bed 102 910 265 1095 n; ward 45 1170 150 1228; cab 155 1170 260 1228; ward 262 1170 373 1228; cab 355 1122 420 1228;
      basin 367 1034 418 1108; wc 455 1105 492 1155 s; shower 522 1033 590 1153; shower 712 545 805 662; wc 825 695 877 738 e; basin 712 768 877 822; cab 812 840 877 903; ward 812 903 877 1000`) },
  n5a: { name: 'Nest+5 (pastki qavat)', up: 'n5b', entry: [190, 62, 's'], stair: [255, 90], tile: Q('150 35 262 115; 262 72 372 115; 235 8 268 75; 268 115 335 282; 390 25 450 75'), balcony: Q('245 290 458 340'),
    rooms: L('142 150 Mehmonxona 52.50 m²; 178 75 Dahliz 6.75 m²; 300 95 Xoll 6.38 m²; 298 195 Oshxona 14.04 m²; 395 182 Ota-ona xonasi 21.01 m²; 350 312 Balkon 10.08 m²'),
    items: K(`tablew 57 50 95 165 dark; chair 40 60 56 78 w; chair 40 88 56 106 w; chair 40 116 56 134 w; chair 96 60 112 78 e; chair 96 88 112 106 e; chair 96 116 112 134 e; chair 66 35 86 49 n; chair 66 168 86 182 s;
      sofa 58 200 90 290 w; rwhite 115 218 165 268; sofa 92 295 190 325 s; arm 175 168 205 195 e; rwhite 200 195 215 210; screen 222 215 232 290 e; stairs 270 8 372 70;
      counter 322 118 335 280; counter 268 118 285 190; rtable 262 225 298 262; chair 252 232 262 255 w; chair 298 232 308 255 e; chair 270 212 290 224 n; chair 270 262 290 274 s; hob 322 130 334 155;
      ward 372 75 392 155; bed 385 205 448 258 e; night 440 192 452 205; night 440 260 452 272; cab 338 118 345 280; basin 412 60 448 74; shower 425 28 452 45; wc 395 30 410 45 w; wc 245 12 262 28 n; basin 236 55 250 70; rail 245 338 458 344`) },
  n5b: { name: 'Nest+5 (yuqori qavat)', down: 'n5a', entry: [285, 95, 'w'], stair: [285, 85], tile: Q('158 10 232 75; 190 65 372 118; 375 12 450 62'), void: Q('5 122 222 340'),
    rooms: L('78 98 Umumiy xona 13.47 m²; 195 50 Hammom 3.51 m²; 270 92 Xoll 7.26 m²; 278 215 Bolalar xonasi 14.92 m²; 390 185 Ota-ona xonasi 23.56 m²; 112 230 Ikki qavatli zal'),
    items: K(`wood 35 43 100 68; chair 55 72 80 95 s; cab 5 15 18 70; sofa 22 85 50 108 w; basin 200 40 220 70; wc 190 15 208 30 n; basin 430 45 448 60; shower 380 15 405 60; stairs 300 10 372 70;
      ward 222 130 240 280; chair 290 135 310 155 n; bed 245 198 285 243 w; bed 245 248 285 293 w; ward 352 120 372 200; bed 385 228 448 273 e; night 440 212 452 224; night 440 287 452 299; ward 420 108 445 130;
      rail 222 120 226 340; rail 5 116 222 120`) },
  n6: { name: 'Nest+6', entry: [378, 420, 'e'], tile: Q('398 108 532 358; 162 265 398 318; 345 318 642 500; 398 358 640 400; 150 322 292 398; 18 322 145 398; 298 320 348 380'), balcony: Q('278 2 530 105'),
    rooms: L('72 92 Ota-ona xonasi 24.48 m²; 205 30 Bolalar xonasi 11.62 m²; 345 195 Bolalar xonasi 11.61 m²; 70 240 Kiyinish xonasi 6.04 m²; 210 215 Garderob 4.51 m²; 270 300 Xoll 9.80 m²; 468 270 Oshxona 22.01 m²; 640 205 Mehmonxona 54.37 m²; 800 310 Bolalar xonasi 16.39 m²; 735 420 Umumiy xona 18.40 m²; 482 405 Kirish xolli 29.44 m²; 230 355 Hammom 5.48 m²; 98 360 Ota-ona hammomi 5.15 m²; 322 340 Xo‘jalik 1.95 m²; 405 40 Balkon 16.88 m²'),
    items: K(`rail 278 2 530 8; arm 30 15 62 50 n; arm 85 15 120 50 n; rwhite 64 25 80 42; night 22 88 36 100; bed 20 100 95 163 w; night 22 165 36 178; cab 145 35 160 195; screen 148 125 155 150 e; ward 20 200 45 320; ward 45 200 115 225; pouf 70 250 125 305;
      wood 185 18 250 40; bed 188 48 232 80 w; night 165 80 182 96; bed 188 110 232 142 w; ward 235 175 262 260; bed 325 140 372 175 w; night 380 122 395 135; ward 372 175 395 255; wood 298 180 320 215;
      sofa 402 112 455 140 n; sofa 402 140 430 210 w; tablew 433 143 478 195 dark; chair 442 197 465 215 s; chair 475 150 490 170 e; chair 475 170 490 190 e; counter 515 180 532 355; counter 400 210 415 300; fridge 400 330 432 355; ward 400 300 415 330; hob 518 215 530 240;
      cab 540 20 560 140; tablew 583 38 622 130 dark; chair 567 45 582 65 w; chair 567 72 582 92 w; chair 567 100 582 120 w; chair 622 45 637 65 e; chair 622 72 637 92 e; chair 622 100 637 120 e; rug 700 52 835 190; sofa 732 26 840 55 n; sofa 678 92 705 185 w; rwhite 760 90 778 108; glasst 778 105 796 190; sofa 738 212 845 238 s; screen 662 110 670 200 w; wood 706 222 740 240; wood 845 180 862 240;
      bed 646 245 678 315 n; night 682 248 695 260; night 698 248 712 260; bed 718 245 752 315 n; cab 772 250 862 268; ward 772 330 862 350; chair 800 268 820 285 n; chair 830 268 850 285 n;
      arm 655 405 690 445 w; rwhite 720 420 750 450; rwhite 775 400 800 425; sofa 815 390 852 465 e; sofa 693 465 825 495 s; screen 695 358 860 368 n;
      shower 18 325 72 355; basin 125 328 142 392; shaft 20 360 45 395; shower 152 325 200 392; basin 180 370 225 392; wc 262 332 290 350 e; shaft 262 368 290 395; cab 322 360 345 378; wood 405 455 510 470; ward 537 475 640 498`) },
  n6c: { name: 'Nest+6 Comfort', entry: [458, 385, 'w'], tile: Q('320 100 428 308; 196 312 515 408; 515 280 582 345; 196 380 300 430; 196 408 240 515; 282 515 390 550; 282 555 390 652; 585 262 680 355; 686 262 780 355'), balcony: Q('312 2 550 90'),
    rooms: L('215 190 Mehmonxona 68.29 m²; 378 200 Oshxona 17.95 m²; 483 140 Bolalar xonasi 15.86 m²; 652 95 Ota-ona xonasi 28.88 m²; 718 232 Kiyinish xonasi 6.72 m²; 718 300 Ota-ona hammomi 6.63 m²; 630 300 Hammom va sauna 10.33 m²; 545 310 Xoll 6.30 m²; 395 350 Kirish xolli 22.00 m²; 55 375 Umumiy xona 20.69 m²; 85 470 Bolalar xonasi 12.55 m²; 103 550 Bolalar xonasi 30.12 m²; 307 488 Xizmatkor xonasi 9.30 m²; 340 535 Xizmatkor hammomi 3.92 m²; 330 610 Hammom 7.69 m²; 220 440 Xoll 3.60 m²; 424 45 Balkon 17.84 m²'),
    items: K(`rail 312 2 550 8; rug 45 40 170 140; sofa 45 15 130 42 n; sofa 140 70 170 150 e; glasst 70 72 85 135; glasst 85 88 100 152; rwhite 147 44 163 60; rwhite 147 152 163 168; sofa 56 180 130 202 s; cab 24 40 40 140; screen 28 55 34 105 w;
      tablew 220 62 252 150 dark; chair 206 68 220 90 w; chair 206 96 220 118 w; chair 206 122 220 145 w; chair 253 68 268 90 e; chair 253 96 268 118 e; chair 253 122 268 145 e; chair 227 48 247 62 n; chair 227 150 247 166 s; arm 57 243 85 275 w; arm 115 243 145 275 s; wood 170 72 188 150;
      sofa 18 283 48 380 w; sofa 48 285 140 310 n; rug 45 312 168 382; rwhite 80 330 108 358; rwhite 105 335 135 360; screen 60 390 175 398 s; wood 8 403 85 428; wood 150 282 195 312;
      counter 320 108 338 300; rtable 368 108 408 150; chair 352 118 368 140 w; chair 408 118 424 140 e; chair 378 95 398 110 n; chair 378 150 398 165 s; wood 405 210 428 300; fridge 320 282 338 305; hob 322 180 333 205;
      ward 433 108 450 150; cab 432 150 448 275; bed 475 148 520 176 e; wood 505 180 533 195; night 522 180 534 195; bed 475 207 520 235 e;
      arm 555 75 585 102 w; arm 555 118 585 145 w; rug 605 90 735 190; bed 625 122 680 192 s; night 612 175 625 190; night 682 175 695 190; sofa 737 82 765 145 e; cab 626 108 682 124;
      ward 660 198 700 215; ward 762 198 782 258; cab 660 215 665 258; basin 715 265 778 285; shower 686 318 742 350; wc 750 305 772 325 e; sauna 586 198 640 262; basin 658 268 675 320; shower 618 322 675 350; wc 594 335 610 352 s;
      wood 288 312 372 328; ward 405 410 465 425; bed 243 415 272 475 n; ward 305 452 368 470; cab 368 475 392 510; sofa 16 462 48 510 w; bed 118 450 144 510 s; cab 145 495 195 510; night 104 490 118 505;
      basin 340 540 365 552; shower 284 518 310 548; wc 368 522 388 540 e; cab 10 514 160 530; bed 68 582 114 650 s; night 55 635 68 648; night 116 635 130 648; arm 12 556 38 582 w; arm 12 600 38 625 w; ward 155 565 175 650; ward 175 632 250 650;
      tub 362 575 388 650; basin 306 630 362 650; shower 284 557 310 590`) },
  n8a: { name: 'Nest+8 Comfort (pastki qavat)', up: 'n8b', entry: [358, 265, 'w'], stair: [318, 338], tile: Q('282 82 445 215; 185 215 455 290; 180 285 232 470; 235 370 305 400; 212 415 300 465; 235 285 330 320'), balcony: Q('265 3 458 80'),
    rooms: L('185 140 Mehmonxona 83.47 m²; 380 160 Oshxona 29.62 m²; 355 245 Kirish xolli 23.85 m²; 62 265 Bolalar xonasi 19.36 m²; 65 385 Bolalar xonasi 15.86 m²; 90 530 Ota-ona xonasi 31.03 m²; 268 515 Garderob 15.32 m²; 270 385 WC 3.57 m²; 255 440 Ota-ona hammomi 4.14 m²; 360 33 Balkon 17.77 m²'),
    items: K(`rail 265 3 458 9; rug 40 40 110 130; sofa 35 20 105 42 n; glasst 58 60 72 112; glasst 72 72 86 124; sofa 118 55 138 122 e; tablew 185 35 212 108 dark; chair 170 40 184 56 w; chair 170 62 184 78 w; chair 170 84 184 100 w; chair 213 40 227 56 e; chair 213 62 227 78 e; chair 213 84 227 100 e;
      sofa 45 145 100 165 s; sofa 120 170 170 192 s; arm 45 200 70 222 w; arm 75 200 95 222 s; screen 20 50 24 110 w; wood 5 135 20 230;
      counter 265 100 280 160; tablew 312 120 345 165; rtable 375 95 415 140; chair 362 105 374 125 w; chair 415 105 428 125 e; chair 385 82 405 94 n; chair 385 142 405 155 s; wood 283 202 382 215; stairs 235 322 330 352;
      rug 40 255 120 300; bed 45 300 100 345 s; ward 128 268 145 330; bed 75 365 125 410 w; ward 140 355 178 372; ward 140 395 178 412; basin 280 372 300 392; wc 240 375 255 395 w; basin 230 420 265 435;
      arm 12 445 32 465 w; arm 12 490 32 510 w; bed 70 448 130 500 w; night 60 448 70 460; night 60 490 70 502; ward 200 480 215 552; ward 228 490 245 560; ward 245 545 330 560; pouf 268 505 292 528`) },
  n8b: { name: 'Nest+8 Comfort (yuqori qavat)', down: 'n8a', entry: [236, 300, 's'], stair: [255, 338], tile: Q('225 235 380 320; 210 230 262 480; 255 375 330 425; 218 450 325 568; 160 338 212 388; 150 495 212 545'), void: Q('8 12 235 232'),
    rooms: L('120 120 Ikki qavatli zal 61.51 m²; 315 160 Bolalar xonasi 17.19 m²; 415 130 Bolalar xonasi 14.95 m²; 300 260 Xoll 31.37 m²; 62 320 Bolalar xonasi 20.58 m²; 183 315 Xizmatkor xonasi 4.79 m²; 100 400 Bolalar xonasi 17.70 m²; 290 445 Hamom; 272 540 Hammom 14.07 m²; 90 535 Ota-ona xonasi 24.52 m²'),
    items: K(`rail 8 232 238 236; rail 236 12 240 236; bed 288 135 335 175 w; ward 265 90 282 190; arm 340 195 360 215 s; bed 405 140 440 200 n; ward 440 90 455 175; rwhite 398 95 412 108;
      bed 40 270 100 320 s; rug 30 250 130 300; ward 135 266 152 330; bed 158 268 180 300 n; cab 185 268 208 290; shower 160 342 180 380; wc 190 360 208 378 e; sofa 5 378 30 420 w; bed 75 380 135 425 w; ward 150 385 215 400;
      sauna 262 425 325 460; tub 262 505 318 540; basin 305 470 320 540; arm 10 455 30 475 w; arm 10 505 30 525 w; bed 70 470 128 520 w; ward 40 552 150 568; basin 165 500 195 515; wc 195 525 208 540 e; stairs 248 315 360 352`) },
};
/** qavat -> shu qavatdagi xonadon turlari (taqsimot taxminiy: ochiq ma'lumot yo'q) */
export function floorTypes(f) {
  if (f <= 14) return ['n1', 'n2c', 'n2'];
  if (f <= 24) return ['n2c', 'n2', 'n3'];
  if (f <= 36) return ['n3', 'n3c', 'n4'];
  if (f <= 44) return ['n4', 'n5a'];
  if (f <= 49) return ['n6', 'n6c'];
  return ['n8a'];
}
