/**
 * LES EXERCICES ANIMÉS, une ligne chacun : `nom | animation | muscles`.
 *
 * Le nom est celui de la fiche (`exercise_reference.name`), l'animation celle d'Open Exercises
 * Dataset (Laurent Wu, CC BY 4.0) : voir docs/architecture/exercise-library.md.
 * Muscles : ceux qu'on vient travailler, le premier donne la famille ; après le point, ceux qui
 * aident. `*` : l'exercice se tient ou se marche, il se compte au temps. Les lettres sont dans
 * `exerciseLibrary.ts`.
 */
export const LIBRARY = `
A-skip|a-skip|mq.fi*
Abduction de hanche allongé sur le côté|side-lying-hip-abduction|f
Abduction de hanche debout|standing-hip-abduction|f
Abduction de hanche poulie|cable-hip-abduction|f
Abduction de hanches assis élastique|band-seated-hip-abduction|f
Adducteur machine|machine-hip-adduction|q
Adduction de hanche allongé sur le côté|side-lying-hip-adduction|q
Adduction de hanche poulie|cable-hip-adduction|q
Appui tendu aux anneaux|ring-support-hold|pt.e*
Arraché barre|barbell-snatch|fiq.ed
Arraché en suspension barre|barbell-hang-snatch|fiq.ed
Arraché puissance barre|barbell-power-snatch|fiq.ed
Arraché puissance en suspension barre|barbell-hang-power-snatch|fiq.ed
Arraché unilatéral barre|barbell-single-arm-snatch|fq.el
Arraché unilatéral haltère|dumbbell-single-arm-snatch|fiq.el
Arraché unilatéral kettlebell|kettlebell-single-arm-snatch|fi.eq
Assis-debout|sit-to-stand|qf.a
Automassage de la bandelette ilio-tibiale au rouleau|foam-roller-it-band-roll|f.q*
Automassage des adducteurs au rouleau|foam-roller-adductor-roll|q*
Automassage des fessiers au rouleau|foam-roller-glute-roll|f*
Automassage des ischio-jambiers au rouleau|foam-roller-hamstring-roll|i*
Automassage des mollets au rouleau|foam-roller-calf-roll|m*
Automassage des quadriceps au rouleau|foam-roller-quad-roll|q*
Automassage des tibias au rouleau|foam-roller-shin-roll|m*
Automassage du haut du dos au rouleau|foam-roller-upper-back-roll|d.z*
Back lever|back-lever|pe.bf*
Balancier de jambe avant-arrière|front-to-back-leg-swing|i.f*
Balancier de jambe latéral|side-to-side-leg-swing|f*
Barre au front|barbell-lying-triceps-extension|t
Barre au front décliné|barbell-decline-lying-triceps-extension|t
Barre au front prise supination|barbell-reverse-grip-lying-triceps-extension|t
Bascule du bassin allongé|supine-pelvic-tilt|al.f*
Bascule du bassin debout|standing-pelvic-tilt|al.f*
Bascule en gainage creux|hollow-body-rock|a.q
Battements de jambes|flutter-kick|a*
Battements de jambes sur le ventre|prone-flutter-kick|fl.i*
Battle rope double vague|battle-rope-double-wave|ve.d*
Battle rope frappe au sol|battle-rope-slam|aed.qf*
Battle rope vagues alternées|battle-rope-alternating-wave|ve.d*
Belt squat machine|belt-squat|qf.i
Bent press kettlebell|kettlebell-bent-press|eo.tf
Bird dog|bird-dog|a.f
Body saw au rouleau|foam-roller-body-saw|a.pd
Box squat avant barre|barbell-front-box-squat|qf.d
Box squat barre|barbell-box-squat|qf.l
Box squat haltères|dumbbell-box-squat|qf.i
Bradford press assis barre|barbell-seated-bradford-press|e.t
Bradford press barre|barbell-bradford-press|e.t
Burpee|burpee|pfq.te
Burpee avec saut en longueur|burpee-broad-jump|pfq.te
Burpee avec saut sur box|burpee-box-jump|pfq.te
Burpee haltères|dumbbell-burpee|pfq.te
Carioca (pas croisés)|carioca|fm.q*
Cercles de bras|arm-circle|e.d*
Cercles de chevilles|ankle-circle|m*
Cercles de genoux|knee-circle|q.i*
Cercles de hanches|hip-circle|f.l*
Cercles de poignets|wrist-circle|v*
Chaise avec levée de genou|wall-sit-march|qf.a
Chat-vache|cat-cow|ld.z*
Chien tête en bas|downward-facing-dog|mi.d*
Chien tête en haut|upward-facing-dog|ap.e*
Ciseaux de jambes|scissor-kick|a.o*
Clamshell|clamshell|f
Clamshell élastique|band-clamshell|f
Contraction isométrique des pectoraux|isometric-chest-squeeze|p.e*
Contraction isométrique du quadriceps|quadriceps-set|q*
Corde à sauter|jump-rope|m.q*
Corde à sauter double-unders|jump-rope-double-under|m.q
Cossack squat|cossack-squat|qf.i
Cossack squat haltère|dumbbell-cossack-squat|qf.i
Course à pied|running|mfq.i*
Course dans les escaliers|stair-running|mfq.i*
Course navette|shuttle-run|mfq.i*
Course sur tapis|treadmill-running|mfq.i*
Crunch|crunch|a.o
Crunch assis poulie|cable-seated-crunch|a.o
Crunch bicyclette|bicycle-crunch|ao
Crunch bicyclette élastique|band-bicycle-crunch|ao
Crunch bras tendus lesté sur ballon|weighted-stability-ball-overhead-crunch|a.o
Crunch debout élastique|band-standing-crunch|a.o
Crunch debout poulie|cable-standing-crunch|a.o
Crunch décliné|decline-crunch|a.o
Crunch et relevé de jambes assis machine|machine-seated-leg-raise-crunch|a
Crunch grenouille|frog-crunch|a.o
Crunch groupé|tuck-crunch|a
Crunch inversé|reverse-crunch|a
Crunch inversé poulie|cable-reverse-crunch|a
Crunch latéral assis contre un mur|wall-seated-side-crunch|o
Crunch lesté|weighted-crunch|a.o
Crunch machine|machine-crunch|a.o
Crunch oblique|oblique-crunch|o.a
Crunch rotatif à genoux élastique|band-kneeling-rotational-crunch|o.a
Crunch rotatif debout élastique|band-standing-rotational-crunch|o.a
Crunch sur ballon|stability-ball-crunch|a.o
Cuban press haltères|dumbbell-cuban-press|e.t
Curl allongé haltères|dumbbell-lying-curl|b.v
Curl allongé poulie|cable-lying-curl|b.v
Curl alterné élastique|band-alternating-curl|b.v
Curl assis barre EZ|ez-bar-seated-curl|b.v
Curl assis élastique|band-seated-curl|b.v
Curl assis haltères|dumbbell-seated-curl|b.v
Curl assis poulie|cable-seated-curl|b.v
Curl au-dessus de la tête poulie|cable-overhead-curl|b.v
Curl barre EZ prise large|ez-bar-wide-grip-curl|b.v
Curl barre EZ prise serrée|ez-bar-close-grip-curl|b.v
Curl barre prise large|barbell-wide-grip-curl|b.v
Curl barre prise serrée|barbell-close-grip-curl|b.v
Curl biceps allongé sur le côté au poids du corps|bodyweight-side-lying-biceps-curl|b.v
Curl biceps aux anneaux|ring-biceps-curl|b.v
Curl biceps machine|machine-biceps-curl|b.v
Curl biceps TRX|suspension-biceps-curl|b.v
Curl concentré barre|barbell-concentration-curl|b.v
Curl concentré barre EZ|ez-bar-concentration-curl|b.v
Curl concentré élastique|band-concentration-curl|b.v
Curl concentré haltère|dumbbell-concentration-curl|b.v
Curl concentré inversé haltère|dumbbell-reverse-grip-concentration-curl|bv
Curl concentré poulie|cable-concentration-curl|b.v
Curl concentré résisté par la jambe|leg-resisted-concentration-curl|b.v
Curl des doigts barre|barbell-finger-curl|v
Curl des doigts haltères|dumbbell-finger-curl|v
Curl du serveur haltère|dumbbell-waiter-curl|b.v
Curl et développé assis haltères|dumbbell-seated-curl-to-press|eb.t
Curl haltères alternés|dumbbell-alternating-curl|b.v
Curl incliné haltères|dumbbell-incline-curl|b.v
Curl incliné poulie|cable-incline-curl|b.v
Curl inversé barre|barbell-reverse-curl|bv
Curl inversé barre EZ|ez-bar-reverse-curl|bv
Curl inversé poulie|cable-reverse-curl|bv
Curl inversé unilatéral haltère|dumbbell-single-arm-reverse-curl|bv
Curl inversé unilatéral poulie|cable-single-arm-reverse-curl|bv
Curl marteau|dumbbell-hammer-curl|bv
Curl marteau alterné assis haltères|dumbbell-seated-alternating-hammer-curl|bv
Curl marteau assis haltères|dumbbell-seated-hammer-curl|bv
Curl marteau croisé haltères|dumbbell-cross-body-hammer-curl|bv
Curl marteau et développé alternés haltères|dumbbell-alternating-hammer-curl-to-press|eb.t
Curl marteau incliné haltères|dumbbell-incline-hammer-curl|bv
Curl marteau pupitre haltères|dumbbell-hammer-preacher-curl|bv
Curl marteau pupitre machine|machine-hammer-preacher-curl|bv
Curl marteau pupitre poulie|cable-hammer-preacher-curl|bv
Curl marteau pupitre unilatéral haltère|dumbbell-single-arm-hammer-preacher-curl|bv
Curl marteau pupitre unilatéral poulie|cable-single-arm-hammer-preacher-curl|bv
Curl marteau unilatéral haltère|dumbbell-single-arm-hammer-curl|bv
Curl poignet assis Smith machine|smith-machine-seated-wrist-curl|v
Curl poignet barre|barbell-wrist-curl|v
Curl poignet barre derrière le dos|barbell-behind-the-back-wrist-curl|v
Curl poignet derrière le dos Smith machine|smith-machine-behind-the-back-wrist-curl|v
Curl poignet élastique|band-wrist-curl|v
Curl poignet haltères prise neutre|dumbbell-neutral-grip-wrist-curl|v
Curl poignet inversé barre|barbell-reverse-wrist-curl|v
Curl poignet inversé élastique|band-reverse-wrist-curl|v
Curl poignet inversé poulie|cable-reverse-wrist-curl|v
Curl poignet inversé unilatéral haltère|dumbbell-single-arm-reverse-wrist-curl|v
Curl poignet poulie derrière le dos|cable-behind-the-back-wrist-curl|v
Curl poignet unilatéral haltère|dumbbell-single-arm-wrist-curl|v
Curl poignet unilatéral haltère prise neutre|dumbbell-single-arm-neutral-grip-wrist-curl|v
Curl poulie basse|cable-curl|b.v
Curl poulie haute|cable-high-pulley-curl|b.v
Curl poulie prise serrée|cable-close-grip-curl|b.v
Curl pupitre alterné haltères|dumbbell-alternating-preacher-curl|b.v
Curl pupitre barre|barbell-preacher-curl|b.v
Curl pupitre barre EZ|ez-bar-preacher-curl|b.v
Curl pupitre haltères|dumbbell-preacher-curl|b.v
Curl pupitre inversé barre|barbell-reverse-grip-preacher-curl|bv
Curl pupitre inversé barre EZ|ez-bar-reverse-grip-preacher-curl|bv
Curl pupitre inversé haltères|dumbbell-reverse-grip-preacher-curl|bv
Curl pupitre inversé machine|machine-reverse-grip-preacher-curl|bv
Curl pupitre inversé poulie|cable-reverse-grip-preacher-curl|bv
Curl pupitre inversé unilatéral haltère|dumbbell-single-arm-reverse-grip-preacher-curl|bv
Curl pupitre inversé unilatéral poulie|cable-single-arm-reverse-grip-preacher-curl|bv
Curl pupitre machine|machine-preacher-curl|b.v
Curl pupitre poulie|cable-preacher-curl|b.v
Curl pupitre unilatéral haltère|dumbbell-single-arm-preacher-curl|b.v
Curl pupitre unilatéral poulie|cable-single-arm-preacher-curl|b.v
Curl Smith machine|smith-machine-curl|b.v
Curl unilatéral appuyé sur banc incliné haltère|dumbbell-incline-bench-single-arm-preacher-curl|b.v
Curl unilatéral bras levé élastique|band-single-arm-overhead-curl|b.v
Curl unilatéral haltère|dumbbell-single-arm-curl|b.v
Curl-up de McGill|mcgill-curl-up|a.o
Curl Zottman haltères|dumbbell-zottman-curl|bv
Curl Zottman pupitre haltères|dumbbell-zottman-preacher-curl|bv
Dead bug|dead-bug|a.o
Descente de box sur une jambe|single-leg-step-down|qf
Développé anti-gravité barre EZ|ez-bar-anti-gravity-press|e.t
Développé Arnold haltères|dumbbell-arnold-press|e.t
Développé Arnold kettlebell|kettlebell-arnold-press|e.t
Développé au sol alterné kettlebells|kettlebell-alternating-floor-press|p.te
Développé au sol barre|barbell-floor-press|pt.e
Développé au sol haltères|dumbbell-floor-press|p.te
Développé au sol kettlebells|kettlebell-floor-press|p.te
Développé au sol unilatéral barre|barbell-single-arm-floor-press|p.te
Développé au sol unilatéral kettlebell|kettlebell-single-arm-floor-press|p.te
Développé bottoms-up kettlebell|kettlebell-bottoms-up-press|ev.t
Développé couché barre|barbell-bench-press|p.te
Développé couché barre avec pause|barbell-pause-bench-press|p.te
Développé couché barre EZ prise serrée|ez-bar-close-grip-bench-press|pt.e
Développé couché barre prise large|barbell-wide-grip-bench-press|p.te
Développé couché barre prise serrée|barbell-close-grip-bench-press|pt.e
Développé couché barre prise supination|barbell-reverse-grip-bench-press|p.te
Développé couché barre prise supination serrée|barbell-reverse-grip-close-grip-bench-press|pt.e
Développé couché élastique|band-bench-press|p.te
Développé couché haltères prise neutre|dumbbell-neutral-grip-bench-press|p.te
Développé couché haltères prise supination|dumbbell-reverse-grip-bench-press|p.te
Développé couché poulie|cable-bench-press|p.te
Développé couché prise large Smith machine|smith-machine-wide-grip-bench-press|p.te
Développé couché prise serrée Smith machine|smith-machine-close-grip-bench-press|pt.e
Développé couché prise supination Smith machine|smith-machine-reverse-grip-bench-press|p.te
Développé couché Smith machine|smith-machine-bench-press|p.te
Développé couché sur ballon haltères|dumbbell-stability-ball-chest-press|p.te
Développé couché unilatéral haltère|dumbbell-single-arm-bench-press|p.te
Développé couché unilatéral haltère prise supination|dumbbell-single-arm-reverse-grip-bench-press|p.te
Développé couché unilatéral sur ballon haltère|dumbbell-stability-ball-single-arm-chest-press|p.te
Développé décliné barre|barbell-decline-bench-press|p.te
Développé décliné barre prise large|barbell-decline-wide-grip-bench-press|p.te
Développé décliné barre prise supination|barbell-decline-reverse-grip-bench-press|p.te
Développé décliné haltères|dumbbell-decline-bench-press|p.te
Développé décliné haltères prise neutre|dumbbell-decline-neutral-grip-bench-press|p.te
Développé décliné machine|machine-decline-chest-press|p.te
Développé décliné poulies|cable-decline-bench-press|p.te
Développé décliné prise large Smith machine|smith-machine-decline-wide-grip-bench-press|p.te
Développé décliné prise serrée Smith machine|smith-machine-decline-close-grip-bench-press|pt.e
Développé décliné prise supination Smith machine|smith-machine-decline-reverse-grip-bench-press|p.te
Développé décliné Smith machine|smith-machine-decline-bench-press|p.te
Développé décliné unilatéral haltère|dumbbell-single-arm-decline-bench-press|p.te
Développé décliné unilatéral poulie|cable-single-arm-decline-bench-press|p.te
Développé épaules alterné assis haltères|dumbbell-seated-alternating-shoulder-press|e.t
Développé épaules alterné haltères|dumbbell-alternating-shoulder-press|e.t
Développé épaules alterné poulie|cable-alternating-shoulder-press|e.t
Développé épaules assis élastique|band-seated-shoulder-press|e.t
Développé épaules assis haltères prise neutre|dumbbell-seated-neutral-grip-shoulder-press|e.t
Développé épaules assis Smith machine|smith-machine-seated-shoulder-press|e.t
Développé épaules avec rotation élastique|band-rotational-overhead-press|e.t
Développé épaules debout Smith machine|smith-machine-standing-shoulder-press|e.t
Développé épaules élastique|band-shoulder-press|e.t
Développé épaules haltères prise neutre|dumbbell-neutral-grip-shoulder-press|e.t
Développé épaules poulies|cable-shoulder-press|e.t
Développé épaules unilatéral haltère|dumbbell-single-arm-shoulder-press|e.t
Développé épaules unilatéral haltère prise neutre|dumbbell-single-arm-neutral-grip-shoulder-press|e.t
Développé épaules unilatéral machine|machine-single-arm-shoulder-press|e.t
Développé guillotine barre|barbell-guillotine-press|p.te
Développé incliné alterné haltères|dumbbell-incline-alternating-bench-press|p.te
Développé incliné barre|barbell-incline-bench-press|p.te
Développé incliné barre prise serrée|barbell-incline-close-grip-bench-press|pt.e
Développé incliné barre prise supination|barbell-incline-reverse-grip-bench-press|p.te
Développé incliné haltères prise neutre|dumbbell-incline-neutral-grip-bench-press|p.te
Développé incliné poulies|cable-incline-bench-press|p.te
Développé incliné prise supination Smith machine|smith-machine-incline-reverse-grip-bench-press|p.te
Développé incliné Smith machine|smith-machine-incline-bench-press|p.te
Développé incliné unilatéral haltère|dumbbell-single-arm-incline-bench-press|p.te
Développé incliné unilatéral poulie|cable-single-arm-incline-bench-press|p.te
Développé landmine|barbell-landmine-press|ep.t
Développé landmine unilatéral|barbell-single-arm-landmine-press|ep.t
Développé militaire alterné kettlebells|kettlebell-alternating-overhead-press|e.t
Développé militaire assis barre|barbell-seated-overhead-press|e.t
Développé militaire assis kettlebells|kettlebell-seated-overhead-press|e.t
Développé militaire barre prise large|barbell-wide-grip-overhead-press|e.t
Développé militaire barre prise serrée|barbell-close-grip-overhead-press|et.z
Développé militaire haltères assis|dumbbell-seated-shoulder-press|e.t
Développé militaire unilatéral kettlebell|kettlebell-single-arm-overhead-press|e.t
Développé nuque assis barre|barbell-seated-behind-the-neck-press|e.t
Développé nuque barre|barbell-behind-the-neck-press|e.t
Développé nuque Smith machine|smith-machine-behind-the-neck-press|e.t
Développé pectoraux assis élastique|band-seated-chest-press|p.te
Développé pectoraux assis poulies|cable-seated-chest-press|p.te
Développé pectoraux debout poulies|cable-standing-chest-press|p.te
Développé pectoraux sur ballon poulies|cable-stability-ball-chest-press|p.te
Développé pectoraux unilatéral avec rotation élastique|band-single-arm-rotational-chest-press|p.te
Développé pectoraux unilatéral sur ballon poulie|cable-stability-ball-single-arm-chest-press|p.te
Développé scapulaire incliné barre|barbell-incline-scapular-press|p
Développé scapulaire incliné haltères|dumbbell-incline-scapular-press|p
Développé scapulaire incliné Smith machine|smith-machine-incline-scapular-press|p
Devil press haltères|dumbbell-devil-press|efq.tp
Dips à la barre fixe|straight-bar-dip|p.te
Dips à la barre fixe lestés|weighted-straight-bar-dip|p.te
Dips assistés à l'élastique|band-assisted-dip|pt.e
Dips aux anneaux|ring-dip|pt.e
Dips coréens|korean-dip|pt.e
Dips impossible|impossible-dip|t.e
Dips pectoraux assistés machine|assisted-chest-dip|p.te
Dips pectoraux lestés|weighted-chest-dip|p.te
Dips russes|russian-dip|pt.e
Dips scapulaires|scapular-dip|z.d
Dips sur ballon|stability-ball-dip|t.ep
Dips sur banc|bench-dip|t.ep
Dips sur banc à un bras|single-arm-bench-dip|t.ep
Dips sur banc lestés|weighted-bench-dip|t.ep
Dips triceps|triceps-dip|t.ep
Dips triceps assistés machine|assisted-triceps-dip|t.ep
Dips triceps au sol|floor-triceps-dip|t.ep
Dips triceps lestés|weighted-triceps-dip|t.ep
Dips triceps machine|machine-triceps-dip|t.ep
Donkey kick|donkey-kick|f.i
Double arraché kettlebells|kettlebell-double-snatch|fi.eq
Double développé militaire kettlebells|kettlebell-double-overhead-press|e.t
Double épaulé-jeté kettlebells|kettlebell-double-clean-and-jerk|efq.ti
Double épaulé kettlebells|kettlebell-double-clean|fi.ql
Double jeté kettlebells|kettlebell-double-jerk|eq.tf
Double moulin kettlebells|kettlebell-double-windmill|of.ei
Double push press kettlebells|kettlebell-double-push-press|eq.tf
Drag curl barre|barbell-drag-curl|b.e
Drag curl poulie|cable-drag-curl|b.e
Dragon flag|dragon-flag|a.d
Drapeau humain|human-flag|do.te*
Écarté au sol haltères|dumbbell-floor-fly|p.e
Écarté aux anneaux|ring-chest-fly|p.be
Écarté couché poulies|cable-lying-fly|p.e
Écarté couché unilatéral haltère|dumbbell-single-arm-fly|p.e
Écarté décliné haltères|dumbbell-decline-fly|p.e
Écarté décliné poulies|cable-decline-fly|p.e
Écarté décliné unilatéral haltère|dumbbell-single-arm-decline-fly|p.e
Écarté décliné unilatéral poulie|cable-single-arm-decline-fly|p.e
Écarté incliné poulies|cable-incline-fly|p.e
Écarté incliné sur ballon poulies|cable-stability-ball-incline-fly|p.e
Écarté incliné unilatéral haltère|dumbbell-single-arm-incline-fly|p.e
Écarté sur ballon haltères|dumbbell-stability-ball-fly|p.e
Écarté TRX|suspension-chest-fly|p.e
Écarté unilatéral sur ballon haltère|dumbbell-stability-ball-single-arm-fly|p.e
Écarté unilatéral sur ballon poulie|cable-stability-ball-single-arm-fly|p.e
Élévation arrière barre|barbell-rear-delt-raise|e.d
Élévation de bras alternée sur ballon|stability-ball-alternating-arm-raise|ed.l
Élévation du bassin sur box|hip-hike|f.o
Élévation frontale alternée assis haltères|dumbbell-seated-alternating-front-raise|e.p
Élévation frontale assis haltères|dumbbell-seated-front-raise|e.p
Élévation frontale barre|barbell-front-raise|e.p
Élévation frontale complète barre|barbell-overhead-front-raise|e.p
Élévation frontale complète haltères|dumbbell-overhead-front-raise|e.p
Élévation frontale disque|plate-front-raise|e.p
Élévation frontale élastique|band-front-raise|e.p
Élévation frontale poulie|cable-front-raise|e.p
Élévation frontale sur banc incliné haltères|dumbbell-incline-front-raise|e
Élévation latérale allongé sur le côté haltère|dumbbell-side-lying-lateral-raise|e.z
Élévation latérale alternée haltères|dumbbell-alternating-lateral-raise|e.z
Élévation latérale assis haltères|dumbbell-seated-lateral-raise|e.z
Élévation latérale élastique|band-lateral-raise|e.z
Élévation latérale landmine|barbell-landmine-lateral-raise|e.z
Élévation latérale machine|machine-lateral-raise|e.z
Élévation latérale puis frontale haltères|dumbbell-lateral-to-front-raise|e.z
Élévation latérale unilatérale haltère|dumbbell-single-arm-lateral-raise|e.z
Élévation latérale unilatérale poulie|cable-single-arm-lateral-raise|e.z
Élévation latérale unilatérale sur banc incliné haltère|dumbbell-incline-single-arm-lateral-raise|e.z
Élévation oblique haltères|dumbbell-scaption-raise|e.z
Élévations frontales haltères|dumbbell-front-raise|e.p
Élévations Y-T-W sur le ventre|prone-y-t-w-raise|ezd.l
Enfiler l'aiguille|thread-the-needle|ed.o*
Épaulé alterné en suspension kettlebells|kettlebell-alternating-hang-clean|fi.q
Épaulé barre|barbell-clean|fiq.l
Épaulé-développé barre|barbell-clean-and-press|feq.ti
Épaulé-développé haltères|dumbbell-clean-and-press|efq.ti
Épaulé-développé unilatéral kettlebell|kettlebell-single-arm-clean-and-press|fei.tq
Épaulé en suspension barre|barbell-hang-clean|fiq.l
Épaulé en suspension bottoms-up kettlebell|kettlebell-bottoms-up-hang-clean|fvi.be
Épaulé en suspension kettlebell|kettlebell-hang-clean|fi.q
Épaulé haltères|dumbbell-clean|fiq.el
Épaulé-jeté barre|barbell-clean-and-jerk|feq.ti
Épaulé-jeté unilatéral kettlebell|kettlebell-single-arm-clean-and-jerk|feq.ti
Épaulé puissance barre|barbell-power-clean|fq.l
Épaulé puissance en suspension barre|barbell-hang-power-clean|fiq.l
Équilibre de la grenouille|frog-stand|ae.tp*
Équilibre sur les mains|handstand|ez.tp*
Équilibre sur planche instable|balance-board-stand|m*
Équilibre sur une jambe|single-leg-balance|m.f*
Ergomètre à bras|arm-ergometer|bet.pd*
Essuie-glaces allongé|lying-windshield-wiper|o.a
Essuie-glaces suspendu|hanging-windshield-wiper|o.d
Étirement de l'élévateur de la scapula|levator-scapulae-stretch|z*
Étirement de l'épaule bras croisé|cross-body-shoulder-stretch|e.d*
Étirement de la bandelette ilio-tibiale debout|standing-it-band-stretch|f.o*
Étirement des adducteurs sur le côté|side-lying-adductor-stretch|q*
Étirement des avant-bras|forearm-stretch|v*
Étirement des extenseurs du poignet|wrist-extensor-stretch|v*
Étirement des fléchisseurs de hanche à genoux|kneeling-hip-flexor-stretch|q*
Étirement des fléchisseurs de hanche sur ballon|stability-ball-hip-flexor-stretch|q*
Étirement des ischio-jambiers allongé|lying-hamstring-stretch|i*
Étirement des ischio-jambiers assis|seated-hamstring-stretch|i.l*
Étirement des ischio-jambiers assis sur ballon|stability-ball-seated-hamstring-stretch|i*
Étirement des ischio-jambiers debout|standing-hamstring-stretch|i*
Étirement des pectoraux assis au rouleau|foam-roller-seated-chest-stretch|pe.d*
Étirement des pectoraux dans une porte|doorway-chest-stretch|p.e*
Étirement des pectoraux debout|standing-chest-stretch|p.e*
Étirement des pectoraux sur ballon|stability-ball-chest-stretch|p.e*
Étirement des poignets à quatre pattes|quadruped-wrist-stretch|v*
Étirement des tibias à genoux|kneeling-shin-stretch|m.q*
Étirement du bas du dos assis|seated-lower-back-stretch|l*
Étirement du bas du dos sur ballon|stability-ball-lower-back-stretch|l*
Étirement du biceps au mur|wall-biceps-stretch|b.ep*
Étirement du coureur en fente|runners-lunge-stretch|q*
Étirement du dormeur (épaule)|sleeper-stretch|e*
Étirement du fessier allongé (figure 4)|lying-figure-four-stretch|f*
Étirement du fessier assis (figure 4)|seated-figure-four-stretch|f*
Étirement du grand dorsal à genoux|kneeling-lat-stretch|d.o*
Étirement du grand dorsal allongé sur le côté|side-lying-lat-stretch|d.o*
Étirement du grand dorsal au rouleau|foam-roller-side-lat-stretch|d*
Étirement du grand dorsal sur ballon|stability-ball-lat-stretch|d.o*
Étirement du haut du dos|upper-back-stretch|d*
Étirement du mollet allongé|lying-calf-stretch|m*
Étirement du mollet assis|seated-calf-stretch|m*
Étirement du mollet au mur genou fléchi|bent-knee-wall-calf-stretch|m*
Étirement du mollet debout|standing-calf-stretch|m*
Étirement du quadriceps à quatre pattes|quadruped-quad-stretch|q*
Étirement du quadriceps allongé|lying-quad-stretch|q*
Étirement du quadriceps debout|standing-quad-stretch|q*
Étirement du quadriceps pied surélevé|couch-stretch|q*
Étirement du triceps bras levé|overhead-triceps-stretch|t.d*
Étirement dynamique de la grenouille|rocking-frog-stretch|q*
Étirement dynamique des adducteurs à genoux|half-kneeling-adductor-rock-back|q*
Étirement dynamique des pectoraux|dynamic-chest-stretch|p.e*
Étirement genoux à la poitrine|knees-to-chest-stretch|fl*
Étirement jambes écartées assis|seated-straddle-stretch|i*
Étirement latéral debout|standing-side-stretch|do*
Étirement latéral du cou|lateral-neck-stretch|z*
Étirement mains aux pieds debout|standing-toe-touch-stretch|i*
Étirement papillon|butterfly-stretch|q*
Extension du cou disque|plate-neck-extension|z
Extension du cou sur le ventre|prone-neck-extension|z
Extension lombaire au sol|floor-back-extension|l.fi
Extension lombaire avec rotation sur ballon|stability-ball-rotational-back-extension|lo.fi
Extension lombaire lestée au banc|weighted-back-extension|lf.i
Extension lombaire lestée sur ballon|weighted-stability-ball-back-extension|l.fi
Extension lombaire machine|machine-back-extension|l.fi
Extension lombaire sur ballon|stability-ball-back-extension|l.fi
Extension lombaire sur une jambe au banc|single-leg-back-extension|lf.i
Extension mollet assis sur une jambe haltère|dumbbell-seated-single-leg-calf-raise|m
Extension mollet assis sur une jambe Smith machine|smith-machine-seated-single-leg-calf-raise|m
Extension mollet buste penché sur une jambe|single-leg-donkey-calf-raise|m
Extension mollet sur une jambe|single-leg-calf-raise|m
Extension mollet sur une jambe à la presse|single-leg-leg-press-calf-raise|m
Extension mollet sur une jambe au hack squat|single-leg-hack-squat-calf-raise|m
Extension mollet sur une jambe élastique|band-single-leg-calf-raise|m
Extension mollet sur une jambe haltère|dumbbell-single-leg-calf-raise|m
Extension mollet sur une jambe poulie|cable-single-leg-calf-raise|m
Extension mollet sur une jambe Smith machine|smith-machine-single-leg-calf-raise|m
Extension mollets à la presse|leg-press-calf-raise|m
Extension mollets assis barre|barbell-seated-calf-raise|m
Extension mollets assis haltères|dumbbell-seated-calf-raise|m
Extension mollets assis machine|seated-calf-raise|m
Extension mollets au hack squat|hack-squat-calf-raise|m
Extension mollets buste penché|donkey-calf-raise|m
Extension mollets buste penché lestée|weighted-donkey-calf-raise|m
Extension mollets buste penché machine|machine-donkey-calf-raise|m
Extension mollets debout|machine-standing-calf-raise|m
Extension mollets debout au poids du corps|bodyweight-standing-calf-raise|m
Extension mollets debout barre|barbell-standing-calf-raise|m
Extension mollets debout élastique|band-standing-calf-raise|m
Extension mollets debout haltères|dumbbell-standing-calf-raise|m
Extension mollets debout poulie|cable-standing-calf-raise|m
Extension mollets debout Smith machine|smith-machine-standing-calf-raise|m
Extension terminale du genou élastique|band-terminal-knee-extension|q
Extension thoracique au rouleau|foam-roller-thoracic-extension|d.p*
Extension triceps à genoux au-dessus de la tête poulie|cable-kneeling-overhead-triceps-extension|t
Extension triceps allongé alternée haltères|dumbbell-lying-alternating-triceps-extension|t
Extension triceps allongé derrière la tête barre|barbell-lying-behind-the-head-triceps-extension|t
Extension triceps allongé derrière la tête barre EZ|ez-bar-lying-behind-the-head-triceps-extension|t
Extension triceps allongé haltères|dumbbell-lying-triceps-extension|t
Extension triceps allongé poulie|cable-lying-triceps-extension|t
Extension triceps allongé unilatérale haltère|dumbbell-lying-single-arm-triceps-extension|t
Extension triceps alternée poulie|cable-alternating-triceps-extension|t
Extension triceps assis au-dessus de la tête barre|barbell-seated-overhead-triceps-extension|t
Extension triceps assis au-dessus de la tête barre EZ|ez-bar-seated-overhead-triceps-extension|t
Extension triceps assis au-dessus de la tête haltère|dumbbell-seated-overhead-triceps-extension|t
Extension triceps au-dessus de la tête barre|barbell-overhead-triceps-extension|t
Extension triceps au-dessus de la tête barre EZ|ez-bar-overhead-triceps-extension|t
Extension triceps au-dessus de la tête élastique|band-overhead-triceps-extension|t
Extension triceps au poids du corps|bodyweight-triceps-extension|t
Extension triceps aux anneaux|ring-triceps-extension|t.a
Extension triceps avec partenaire|partner-resisted-overhead-triceps-extension|t
Extension triceps concentrée poulie|cable-concentration-triceps-extension|t
Extension triceps croisée poulies|cable-cross-body-triceps-extension|t
Extension triceps déclinée barre EZ|ez-bar-decline-lying-triceps-extension|t
Extension triceps déclinée haltères|dumbbell-decline-triceps-extension|t
Extension triceps inclinée au-dessus de la tête poulie|cable-incline-overhead-triceps-extension|t
Extension triceps inclinée barre EZ|ez-bar-incline-triceps-extension|t
Extension triceps inclinée haltères|dumbbell-incline-triceps-extension|t
Extension triceps inclinée Smith machine|smith-machine-incline-triceps-extension|t
Extension triceps latérale élastique|band-side-triceps-extension|t
Extension triceps machine|machine-triceps-extension|t
Extension triceps poulie prise supination|cable-reverse-grip-triceps-pushdown|t
Extension triceps TRX|suspension-triceps-extension|t.a
Extension triceps unilatérale au-dessus de la tête haltère|dumbbell-single-arm-overhead-triceps-extension|t
Extension triceps unilatérale au-dessus de la tête poulie|cable-single-arm-overhead-triceps-extension|t
Face pull aux anneaux|ring-face-pull|ed.b
Face pull élastique|band-face-pull|ed.b
Face pull TRX|suspension-face-pull|ed.b
Fallout aux anneaux|ring-fallout|a.pd
Fallout TRX|suspension-fallout|a.pd
Fente arrière|reverse-lunge|qf.i
Fente arrière barre|barbell-reverse-lunge|qf.i
Fente arrière bras levés|reverse-lunge-with-overhead-reach|q.ef*
Fente arrière glissée|sliding-reverse-lunge|qf.i
Fente arrière haltères|dumbbell-reverse-lunge|qf.i
Fente arrière kettlebells|kettlebell-reverse-lunge|qf.i
Fente arrière Smith machine|smith-machine-reverse-lunge|qf.i
Fente avant|forward-lunge|qf.i
Fente avant barre|barbell-forward-lunge|qf.i
Fente avant haltère côté opposé|dumbbell-contralateral-forward-lunge|qf.i
Fente avec passage sous la jambe kettlebell|kettlebell-lunge-pass-through|qf.i
Fente avec rotation|lunge-with-twist|qf.i
Fente bulgare au poids du corps|bulgarian-split-squat|qf.i
Fente bulgare barre|barbell-bulgarian-split-squat|qf.i
Fente bulgare élastique|band-bulgarian-split-squat|qf.i
Fente bulgare haltères|dumbbell-bulgarian-split-squat|qf.i
Fente bulgare Smith machine|smith-machine-bulgarian-split-squat|qf.i
Fente bulgare TRX|suspension-bulgarian-split-squat|qf.i
Fente croisée|curtsy-lunge|qf.i
Fente croisée haltères|dumbbell-curtsy-lunge|qf.i
Fente du sprinteur Smith machine|smith-machine-sprinter-lunge|qf.i
Fente et curl haltères|dumbbell-lunge-to-curl|bfq.i
Fente latérale|lateral-lunge|qf.i
Fente latérale barre|barbell-lateral-lunge|qf.i
Fente latérale haltères|dumbbell-lateral-lunge|qf.i
Fente marchée|walking-lunge|qf.i
Fente marchée barre|barbell-walking-lunge|qf.i
Fente marchée haltères|dumbbell-walking-lunge|qf.i
Fente marchée sandbag|sandbag-walking-lunge|qf.i
Fente sautée|jumping-lunge|qf.i
Fire hydrant|fire-hydrant|f
Flexion du cou allongé|lying-neck-curl|z
Flexion du cou disque|plate-neck-curl|z
Flexion-extension des chevilles|ankle-pump|m*
Foulées bondissantes|bounding|qmf.i
Frappe de pneu à la masse|sledgehammer-tire-slam|do.eq
Front lever|front-lever|ad.f*
Full planche (gymnastique)|planche|ae.tp*
Gainage creux|hollow-body-hold|a.q*
Genoux-poitrine assis|seated-knee-tuck|a
Genoux-poitrine sur ballon|stability-ball-knee-tuck|a.e
Genoux-poitrine sur banc|bench-knee-tuck|a
Genoux-poitrine TRX|suspension-knee-tuck|a.e
Glissement de talon|heel-slide|iq*
Glissement des bras au mur|wall-slide|e*
Glute-ham raise|glute-ham-raise|fi.l
Goblet squat haltère|dumbbell-goblet-squat|qf
Goblet squat kettlebell|kettlebell-goblet-squat|qf.d
Good morning assis barre|barbell-seated-good-morning|lf.i
Good morning assis machine|machine-seated-good-morning|lf.i
Good morning barre|barbell-good-morning|fi.l
Good morning élastique|band-good-morning|fi.l
Good morning Smith machine|smith-machine-good-morning|fi.l
Grand étirement en fente|worlds-greatest-stretch|q.df*
Grimper à la corde|rope-climb|dv.bq
Hack squat barre|barbell-hack-squat|qf.i
Hack squat machine|hack-squat|qf
Hack squat machine pieds serrés|close-stance-hack-squat|q.f
Hack squat Smith machine|smith-machine-hack-squat|qf.i
Halo disque|plate-halo|e.td*
Halo kettlebell|kettlebell-halo|e.td*
High pull en suspension barre|barbell-hang-high-pull|fqz.ei
High pull sumo kettlebell|kettlebell-sumo-high-pull|fiz.eq
Hip thrust à genoux élastique|band-kneeling-hip-thrust|f.i
Hip thrust au poids du corps|bodyweight-hip-thrust|f.i
Hip thrust barre|barbell-hip-thrust|f.i
Hip thrust haltère|dumbbell-hip-thrust|f.i
Hip thrust machine|machine-hip-thrust|f.i
Hip thrust Smith machine|smith-machine-hip-thrust|f.i
Hip thrust sur une jambe|single-leg-hip-thrust|f.i
Hip thrust sur une jambe haltère|dumbbell-single-leg-hip-thrust|f.i
Huit entre les jambes kettlebell|kettlebell-figure-8|fi.l
Hyperextension inversée machine|reverse-hyperextension|fl.i
Hyperextension inversée sur ballon|stability-ball-reverse-hyperextension|fl.i
Hyperextension inversée sur banc|bench-reverse-hyperextension|fl.i
Inclinaison latérale au banc à 45°|45-side-bend|o.l
Inclinaison latérale barre|barbell-side-bend|o.l
Inclinaison latérale haltère|dumbbell-side-bend|o.l
Inclinaison latérale poulie|cable-side-bend|o
Inclinaison latérale sur ballon haltère|dumbbell-stability-ball-side-bend|o.l
Jefferson curl barre|barbell-jefferson-curl|il.df
Jefferson squat barre|barbell-jefferson-squat|qf.i
Jeté en fente barre|barbell-split-jerk|efq.t
Jeté en squat barre|barbell-squat-jerk|efq.t
Jeté unilatéral kettlebell|kettlebell-single-arm-jerk|eq.tf
JM press barre|barbell-jm-press|t.ep
JM press barre EZ|ez-bar-jm-press|t.ep
Jumping jack|jumping-jack|mq.ef*
Kickback fessier élastique|band-glute-kickback|f.i
Kickback fessier machine|machine-glute-kickback|f.i
Kickback fessier poulie|cable-glute-kickback|f.i
Kickback triceps alterné haltères|dumbbell-alternating-triceps-kickback|t
Kickback triceps haltères|dumbbell-triceps-kickback|t
Kickback triceps poulie|cable-triceps-kickback|t
Kickback triceps unilatéral haltère|dumbbell-single-arm-triceps-kickback|t
Kickback triceps unilatéral poulie|cable-single-arm-triceps-kickback|t
L-sit|l-sit|a.te*
L-sit aux anneaux|ring-l-sit|a.te*
Lancer arrière par-dessus la tête médecine-ball|medicine-ball-overhead-backward-throw|qfi.el
Lancer au-dessus de la tête médecine-ball|medicine-ball-overhead-throw|qef.td
Lancer avec rotation médecine-ball|medicine-ball-rotational-throw|o.ef
Lancer poitrine allongé médecine-ball|medicine-ball-lying-chest-throw|pt.e
Leg curl à genoux machine|kneeling-leg-curl|i
Leg curl allongé haltère|dumbbell-lying-leg-curl|i
Leg curl allongé machine|lying-leg-curl|i
Leg curl assis machine|seated-leg-curl|i
Leg curl debout au poids du corps|bodyweight-standing-leg-curl|i
Leg curl glissé au sol|sliding-leg-curl|i.f
Leg curl sur ballon|stability-ball-hamstring-curl|i.f
Leg curl sur une jambe sur ballon|stability-ball-single-leg-hamstring-curl|fi.a
Leg curl TRX|suspension-hamstring-curl|i.f
Leg extension élastique|band-leg-extension|q
Leg extension unilatéral machine|single-leg-extension|q
Leg press|leg-press|qf.i
Maltese aux anneaux|ring-maltese-hold|pe.b*
Maltese jambes écartées aux anneaux|ring-straddle-maltese-hold|pe.b*
Marche|walking|mfq.i*
Marche bras levé haltère|dumbbell-single-arm-overhead-carry|eo.p*
Marche bras levé kettlebell|kettlebell-overhead-carry|eo.t*
Marche de l'ours|bear-crawl|aeq.tf*
Marche de la chenille|inchworm|i.e*
Marche du crabe|crab-walk|ft.ei*
Marche du fermier kettlebells|kettlebell-farmers-walk|vz.dq*
Marche du fermier trap bar|trap-bar-farmers-walk|vz.dq*
Marche en rack kettlebells|kettlebell-rack-carry|ad.eq*
Marche fléchisseurs de hanche élastique|band-hip-flexor-march|q.a
Marche Frankenstein|frankenstein-walk|i.q*
Marche genou à la poitrine|walking-knee-hug|f*
Marche inclinée sur tapis|treadmill-incline-walk|mfq.i*
Marche latérale élastique|band-lateral-walk|f
Marche sandbag contre la poitrine|sandbag-bear-hug-carry|ad.bq*
Marche sur tapis|treadmill-walking|mfq.i*
Marche valise haltère|dumbbell-suitcase-carry|vo.qf*
Marche valise kettlebell|kettlebell-suitcase-carry|vo.qf*
Mobilisation de la cheville genou au mur|knee-to-wall-ankle-mobilization|m*
Monster walk élastique|band-monster-walk|f
Montée d'escaliers|stair-climbing|qf.i*
Montée en front lever|front-lever-raise|ad.f
Montée latérale sur box|lateral-step-up|qf
Montée sur box|step-up|qf.i
Montée sur box barre|barbell-step-up|qf.i
Montée sur box élastique|band-step-up|qf.i
Montée sur box et curl haltères|dumbbell-step-up-to-curl|bfq.i
Montée sur box haltères|dumbbell-step-up|qf.i
Montées de genoux|high-knee|q.a*
Montées de genoux contre un mur|wall-high-knee|q.a*
Moulin kettlebell|kettlebell-windmill|of.ei
Mountain climber|mountain-climber|a.eq*
Mountain climber croisé|cross-body-mountain-climber|o.eq*
Muscle-up|muscle-up|dt.be
Muscle-up aux anneaux|ring-muscle-up|dt.be
Muscle-up avec élan|kipping-muscle-up|dt.p
Muscle-up lesté|weighted-muscle-up|dt.be
Natation|swimming|ed.tp*
Nordic curl|nordic-hamstring-curl|i
Nordic curl assisté poulie|cable-assisted-nordic-hamstring-curl|i
Nordic curl inversé|reverse-nordic-curl|q.f
Oiseau allongé haltères|dumbbell-lying-reverse-fly|e.d
Oiseau allongé poulies|cable-lying-reverse-fly|e.d
Oiseau allongé unilatéral haltère|dumbbell-lying-single-arm-reverse-fly|e.d
Oiseau assis poulies|cable-seated-reverse-fly|e.d
Oiseau élastique|band-reverse-fly|e.d
Oiseau poulie buste penché|cable-bent-over-reverse-fly|e.d
Oiseau poulies hautes|cable-high-reverse-fly|e.d
Oiseau sur banc incliné haltères|dumbbell-incline-reverse-fly|e.d
Oiseau unilatéral buste penché poulie|cable-single-arm-bent-over-reverse-fly|e.d
Oiseau unilatéral haltère|dumbbell-single-arm-reverse-fly|e.d
Ouverture thoracique allongé|thoracic-open-book|pd.e*
Overhead squat barre|barbell-overhead-squat|qf.pd
Pallof press au-dessus de la tête élastique|band-overhead-pallof-press|ao.te
Pallof press élastique|band-pallof-press|ao.e
Pallof press poulie|cable-pallof-press|ao.e
Pas chassés|lateral-shuffle|fq*
Pas rapides sur place|quick-feet|mq.f*
Passage d'épaules élastique|band-shoulder-pass-through|pe.d*
Passe poitrine médecine-ball|medicine-ball-chest-pass|pt.e
Pec deck machine|pec-deck-fly|p.e
Pendulum squat machine|pendulum-squat|qf
Pieds à la barre|toes-to-bar|a.d
Pike sur ballon|stability-ball-pike|a.e
Pike TRX|suspension-pike|a.e
Pin press barre|barbell-pin-press|p.e
Pincement de disque|plate-pinch|v*
Pistol squat|pistol-squat|qf
Pistol squat haltère|dumbbell-pistol-squat|qf.i
Pistol squat kettlebell|kettlebell-pistol-squat|qf
Pistol squat TRX|suspension-pistol-squat|qf.i
Planche|plank|a.pf*
Planche avec rotation|plank-rotation|o.e
Planche Copenhague|copenhagen-plank|q.f*
Planche de l'ours|bear-plank|a.ep*
Planche dynamique coudes-mains|plank-up-down|at.ep
Planche haute|high-plank|a.pf*
Planche inversée|reverse-plank|f.te*
Planche inversée jambe levée|reverse-plank-with-leg-lift|f.te
Planche jack|plank-jack|af.p*
Planche latérale|side-plank|o.f*
Planche latérale avec abduction de hanche|side-plank-hip-abduction|of.a
Planche latérale avec adduction de hanche|side-plank-hip-adduction|o.f
Planche latérale avec oiseau haltère|dumbbell-side-plank-rear-delt-fly|oe.df
Planche latérale avec rotation|side-plank-rotation|o.e
Planche latérale dynamique|side-plank-dip|o.f
Planche latérale inclinée|incline-side-plank|o.f*
Planche latérale sur les genoux|kneeling-side-plank|o.f*
Planche lean (gymnastique)|planche-lean|ae.tp*
Planche lestée|weighted-plank|a.pf*
Planche sur ballon|stability-ball-plank|a.ef*
Planche sur Bosu|bosu-ball-plank|a.ef*
Planche sur les genoux|kneeling-plank|a.p*
Planche toucher d'épaule|plank-shoulder-tap|oa.f
Pompes à un bras|single-arm-push-up|p.te
Pompes archer|archer-push-up|p.te
Pompes aux anneaux|ring-push-up|p.te
Pompes claquées|clap-push-up|pt.e
Pompes contre un mur|wall-push-up|p.te
Pompes déclinées|decline-push-up|p.te
Pompes diamant|diamond-push-up|pt.e
Pompes élastique|band-push-up|p.te
Pompes en déficit sur haltères|dumbbell-deficit-push-up|p.te
Pompes en équilibre sur les mains|handstand-push-up|e.t
Pompes en full planche (gymnastique)|planche-push-up|pe.t
Pompes et planche latérale|push-up-to-side-plank|po.te
Pompes hindoues|hindu-push-up|p.te
Pompes horloge|clock-push-up|p.te
Pompes inclinées|incline-push-up|p.te
Pompes inclinées prise supination|incline-reverse-grip-push-up|p.te
Pompes lestées|weighted-push-up|p.te
Pompes piquées|pike-push-up|e.t
Pompes piquées sur ballon|stability-ball-pike-push-up|e.t
Pompes pliométriques|plyometric-push-up|p.te
Pompes pliométriques kettlebell|kettlebell-plyometric-push-up|pt.e
Pompes plus (scapulaires)|push-up-plus|p.te
Pompes prise large|wide-grip-push-up|p.te
Pompes prise serrée|close-grip-push-up|pt.e
Pompes pseudo-planche|pseudo-planche-push-up|pe.t
Pompes scapulaires|scapular-push-up|p
Pompes scapulaires inclinées|incline-scapular-push-up|p
Pompes serrées élastique|band-close-grip-push-up|pt.e
Pompes serrées inclinées|incline-close-grip-push-up|pt.e
Pompes serrées sur ballon|stability-ball-close-grip-push-up|pt.e
Pompes serrées sur haltères|dumbbell-close-grip-push-up|pt.e
Pompes serrées sur les genoux|kneeling-close-grip-push-up|pt.e
Pompes Spiderman|spiderman-push-up|p.te
Pompes Superman|superman-push-up|pt.e
Pompes sur ballon|stability-ball-push-up|p.te
Pompes sur Bosu|bosu-ball-push-up|p.te
Pompes sur les genoux|kneeling-push-up|p.te
Pompes sur médecine-ball|medicine-ball-push-up|pt.e
Pompes toucher d'épaule|shoulder-tap-push-up|p.te
Pompes triceps allongé sur le côté|side-lying-triceps-push-up|t.ep
Pompes TRX|suspension-push-up|p.te
Pont fessier|glute-bridge|f.i
Pont fessier barre|barbell-glute-bridge|f.i
Pont fessier élastique|band-glute-bridge|f.i
Pont fessier en marchant|glute-bridge-march|f.i
Pont fessier grenouille|frog-pump|f.i
Pont fessier haltère|dumbbell-glute-bridge|f.i
Pont fessier pieds surélevés|feet-elevated-glute-bridge|f.i
Pont fessier pieds surélevés barre|barbell-feet-elevated-glute-bridge|f.i
Pont fessier sur une jambe|single-leg-glute-bridge|f.i
Posture de l'enfant|childs-pose|dl.f*
Posture du pigeon|pigeon-pose|f*
Posture du sphinx|sphinx-stretch|a*
Poussée de traîneau|sled-push|fq.e*
Poussée des coudes sur le dos|supine-elbow-press|ed.z
Presse à cuisses alternée|alternating-leg-press|qf
Presse à cuisses pieds écartés|wide-stance-leg-press|qf.i
Presse à cuisses sur une jambe|single-leg-press|qf.i
Presse à cuisses verticale Smith machine|smith-machine-vertical-leg-press|qf.i
Presse à mollets machine|machine-calf-press|m
Pression isométrique du cou|isometric-neck-press|z*
Pronation de l'avant-bras haltère|dumbbell-forearm-pronation|v
Pull-apart élastique|band-pull-apart|e.z
Pull-over allongé poulie|cable-lying-pullover|d.tp
Pull-over barre|barbell-pullover|d.tp
Pull-over barre EZ|ez-bar-pullover|d.tp
Pull-over décliné barre|barbell-decline-pullover|dp.t
Pull-over et développé barre|barbell-pullover-to-press|dp.te
Pull-over haltère|dumbbell-pullover|dp.t
Pull-over machine|machine-pullover|d.tp
Pull-over sur ballon haltère|dumbbell-stability-ball-pullover|d.t
Pull-through élastique|band-pull-through|fi.l
Pull-through poulie|cable-pull-through|fi.l
Pull-through sumo haltère|dumbbell-sumo-pull-through|fi.l
Push jerk barre|barbell-push-jerk|efq.t
Push press barre|barbell-push-press|eq.tf
Push press unilatéral kettlebell|kettlebell-single-arm-push-press|eq.tf
Pushdown triceps|cable-triceps-pushdown|t
Pushdown triceps élastique|band-triceps-pushdown|t
Rack pull barre|barbell-rack-pull|lf.i
Rameur|rowing-machine|fdq.bi*
Relevé de bassin jambes tendues sur banc incliné|incline-straight-leg-hip-raise|a
Relevé de genoux à la chaise romaine|captains-chair-knee-raise|a.o
Relevé de genoux oblique suspendu|hanging-oblique-knee-raise|o.v
Relevé de genoux suspendu|hanging-knee-raise|a
Relevé de jambe alterné assis barre|barbell-seated-alternating-leg-raise|q.a
Relevé de jambes à la chaise romaine|captains-chair-leg-raise|a
Relevé de jambes allongé|lying-leg-raise|a
Relevé de jambes allongé élastique|band-lying-leg-raise|a
Relevé de jambes allongé sur banc|bench-lying-leg-raise|a
Relevé de jambes assis|seated-leg-raise|q.a
Relevé de jambes aux barres parallèles|parallel-bar-leg-raise|a.t
Relevé de jambes latéral aux barres parallèles|parallel-bar-side-leg-raise|o.t
Relevé de jambes suspendu avec rotation|hanging-twisting-leg-raise|o.d
Relevé de jambes suspendu lesté|weighted-hanging-leg-raise|a.v
Relevé de pointe unilatéral élastique|band-single-leg-reverse-calf-raise|m
Relevé de pointes Smith machine|smith-machine-reverse-calf-raise|m
Relevé de pointes (tibial antérieur)|tibialis-raise|m
Relevé turc kettlebell|kettlebell-turkish-get-up|aef.tq
Renegade row haltères|dumbbell-renegade-row|d.tb
Renegade row kettlebells|kettlebell-renegade-row|d.tb
Rentré de menton|chin-tuck|z*
Retournement de pneu|tire-flip|fiq.el
Rollout abdominal barre|barbell-rollout|a.pd
Rollout debout barre|barbell-standing-rollout|a.pd
Rotation contrôlée de l'épaule (CAR)|shoulder-car|e.d*
Rotation de hanches 90/90|90-90-hip-switch|f*
Rotation de hanches à plat ventre sur ballon|stability-ball-prone-hip-rotation|f.l*
Rotation de l'avant-bras haltère|dumbbell-single-arm-forearm-rotation|v
Rotation du buste à genoux machine|machine-kneeling-torso-rotation|o.a
Rotation du buste à plat ventre sur ballon|stability-ball-prone-twist|o.fl
Rotation du buste assis barre|barbell-seated-twist|o.a
Rotation du buste assis élastique|band-seated-twist|o.a
Rotation du buste assis lestée sur ballon|weighted-stability-ball-seated-twist|o.a
Rotation du buste assis machine|machine-seated-torso-rotation|o.a
Rotation du buste assis poulie|cable-seated-twist|o.a
Rotation du buste debout|standing-torso-rotation|od.pl*
Rotation du buste debout barre|barbell-standing-twist|o.a
Rotation du buste poulie|cable-torso-rotation|o.a
Rotation du cou|neck-rotation|z*
Rotation externe de l'épaule debout haltère|dumbbell-standing-external-rotation|e
Rotation externe de l'épaule élastique|band-external-rotation|e
Rotation externe de l'épaule sur le côté haltère|dumbbell-side-lying-external-rotation|e
Rotation interne de hanche allongé élastique|band-lying-hip-internal-rotation|f
Rotation interne de hanche assis élastique|band-seated-hip-internal-rotation|f
Rotation interne de l'épaule assis poulie|cable-seated-shoulder-internal-rotation|e.p
Rotation interne de l'épaule élastique|band-internal-rotation|e.p
Rotation landmine|barbell-landmine-rotation|o.a
Rotation thoracique à quatre pattes|quadruped-thoracic-rotation|od.p*
Roue abdominale assistée à l'élastique|band-assisted-ab-wheel-rollout|a.pd
Roue abdominale debout|ab-wheel-standing-rollout|a.pd
Rouleau de poignet lesté|wrist-roller|v.e
Roulement d'épaules|shoulder-roll|zd.e*
Rowing alterné buste penché kettlebells|kettlebell-alternating-bent-over-row|d.be
Rowing arrière d'épaule à genoux poulie|cable-kneeling-rear-delt-row|ed.b
Rowing arrière d'épaule allongé haltères|dumbbell-lying-rear-delt-row|ed.b
Rowing arrière d'épaule barre|barbell-rear-delt-row|ed.bl
Rowing arrière d'épaule élastique|band-rear-delt-row|ed.b
Rowing arrière d'épaule haltères|dumbbell-rear-delt-row|ed.bl
Rowing arrière d'épaule poulie|cable-rear-delt-row|ed.b
Rowing arrière d'épaule Smith machine|smith-machine-rear-delt-row|ed.bl
Rowing arrière d'épaule unilatéral poulie|cable-single-arm-rear-delt-row|ed.b
Rowing assis alterné machine prise serrée|machine-seated-alternating-close-grip-row|d.be
Rowing assis alterné poulies|cable-seated-alternating-row|d.be
Rowing assis élastique|band-seated-row|d.be
Rowing assis machine|machine-seated-row|d.be
Rowing assis unilatéral avec rotation élastique|band-seated-single-arm-rotational-row|d.be
Rowing assis unilatéral machine|machine-seated-single-arm-row|d.be
Rowing aux anneaux|ring-row|d.be
Rowing barre EZ prise supination|ez-bar-reverse-grip-bent-over-row|d.be
Rowing barre prise supination|barbell-reverse-grip-bent-over-row|d.be
Rowing buste penché kettlebells|kettlebell-bent-over-row|d.be
Rowing buste penché Smith machine|smith-machine-bent-over-row|d.be
Rowing debout au poids du corps|bodyweight-standing-row|d.be
Rowing debout poulie|cable-standing-row|d.be
Rowing debout unilatéral au poids du corps|bodyweight-single-arm-standing-row|d.be
Rowing élastique|band-row|d.be
Rowing gorille kettlebells|kettlebell-gorilla-row|d.be
Rowing haltères buste penché|dumbbell-bent-over-row|d.be
Rowing haltères prise supination|dumbbell-reverse-grip-bent-over-row|d.be
Rowing haut à genoux poulie|cable-kneeling-high-row|d.be
Rowing haut assis poulie|cable-seated-high-row|d.be
Rowing haut assis poulie prise supination|cable-seated-reverse-grip-high-row|d.be
Rowing haut machine|machine-high-row|d.be
Rowing haut machine prise supination|machine-reverse-grip-high-row|d.be
Rowing haut unilatéral à genoux poulie|cable-kneeling-single-arm-high-row|d.be
Rowing haut unilatéral machine|machine-single-arm-high-row|d.be
Rowing incliné barre|barbell-incline-row|d.be
Rowing incliné barre prise supination|barbell-incline-reverse-grip-row|d.be
Rowing incliné poulie|cable-incline-row|d.be
Rowing kayak poulie|cable-kayak-row|d.te
Rowing landmine unilatéral|barbell-single-arm-landmine-row|d.be
Rowing Pendlay barre|barbell-pendlay-row|d.be
Rowing prise serrée Smith machine|smith-machine-close-grip-bent-over-row|d.be
Rowing prise supination Smith machine|smith-machine-reverse-grip-bent-over-row|d.be
Rowing sur banc incliné haltères|dumbbell-incline-row|d.be
Rowing sur banc incliné haltères prise supination|dumbbell-incline-reverse-grip-row|d.be
Rowing T-bar machine|machine-t-bar-row|d.be
Rowing T-bar machine prise supination|machine-reverse-grip-t-bar-row|d.be
Rowing TRX|suspension-row|d.be
Rowing unilatéral avec rotation poulie|cable-single-arm-rotational-row|d.be
Rowing unilatéral buste penché poulie|cable-single-arm-bent-over-row|d.be
Rowing unilatéral élastique|band-single-arm-row|d.be
Rowing unilatéral kettlebell|kettlebell-single-arm-row|d.be
Rowing unilatéral Smith machine|smith-machine-single-arm-row|d.be
Rowing unilatéral sur banc incliné haltère prise supination|dumbbell-single-arm-incline-reverse-grip-row|d.be
Russian twist lesté|weighted-russian-twist|o.a
Russian twist médecine-ball|medicine-ball-russian-twist|o.a
Russian twist sur ballon poulie|cable-stability-ball-russian-twist|o.a
Sandbag à l'épaule|sandbag-shouldering|fiq.bd
Saut à cloche-pied|single-leg-hop|qmf.i
Saut de box réception sur une jambe|box-drop-to-single-leg-landing|qmf.i
Saut depuis les genoux barre|barbell-kneeling-jump-squat|qf.i
Saut du patineur|skater-hop|qf
Saut en arrière|backward-jump|qmf.i
Saut en ciseaux|scissor-jump|qmf.i
Saut en contrebas|depth-jump|qmf.i
Saut en étoile|star-jump|qf.i
Saut en longueur sans élan|broad-jump|qmf.i
Saut groupé|tuck-jump|qf.i
Saut latéral sur box|lateral-box-jump|qmf.i
Saut sur box|box-jump|qmf.i
Saut sur box à une jambe|single-leg-box-jump|qmf.i
Saut trap bar|trap-bar-jump|qmf.i
Sauts latéraux par-dessus une ligne|lateral-line-hop|m.qf
Sauts pogo|pogo-jump|m.q
Scorpion au sol|prone-scorpion|lo.pf*
Seal row barre|barbell-seal-row|d.be
Serrage de la main machine|machine-grip-squeeze|v
Serratus punch élastique|band-serratus-punch|p.e
Shadow boxing|shadowboxing|eo.tq*
Shadow boxing crochets|shadowboxing-hook|eo.tp*
Shrimp squat|shrimp-squat|qf.i
Shrug barre|barbell-shrug|z.v
Shrug décliné haltères|dumbbell-decline-shrug|z.d
Shrug derrière le dos Smith machine|smith-machine-behind-the-back-shrug|z.v
Shrug élastique|band-shrug|z.v
Shrug machine|machine-shrug|z.v
Shrug sans prise machine|machine-gripless-shrug|z.d
Shrug Smith machine|smith-machine-shrug|z.v
Shrug sur banc incliné haltères|dumbbell-incline-shrug|z.d
Shrug trap bar|trap-bar-shrug|z.d
Simulateur d'escalier|stair-climber|mfq.i*
Sissy squat|sissy-squat|q
Sissy squat lesté|weighted-sissy-squat|q
Sit-up|sit-up|a
Sit-up au banc GHD|ghd-sit-up|a.q
Sit-up avec développé barre|barbell-press-sit-up|a.te
Sit-up avec développé élastique|band-press-sit-up|a
Sit-up décliné|decline-sit-up|a
Sit-up décliné avec rotation|decline-twisting-sit-up|o
Sit-up décliné lesté|weighted-decline-sit-up|a
Sit-up lesté|weighted-sit-up|a
Sit-up papillon|butterfly-sit-up|a.o
SkiErg|ski-erg|ad.tq*
Skin the cat|skin-the-cat|ad.bp
Skip puissant|power-skip|qfm.i
Slam avec rotation médecine-ball|medicine-ball-rotational-slam|ado.eq
Slam médecine-ball|medicine-ball-slam|aed.tq
Slam unilatéral médecine-ball|medicine-ball-single-arm-slam|aed.tf
Snatch balance barre|barbell-snatch-balance|qef.td
Soulevé de terre appui décalé haltères|dumbbell-kickstand-deadlift|fi.l
Soulevé de terre barre|barbell-deadlift|fi.ql
Soulevé de terre barre avec pause|barbell-pause-deadlift|fi.dq
Soulevé de terre en déficit barre|barbell-deficit-deadlift|fi.l
Soulevé de terre haltères|dumbbell-deadlift|fi.ql
Soulevé de terre jambes tendues barre|barbell-stiff-leg-deadlift|fi.l
Soulevé de terre jambes tendues élastique|band-stiff-leg-deadlift|fi.l
Soulevé de terre jambes tendues haltères|dumbbell-stiff-leg-deadlift|fi.l
Soulevé de terre kettlebell|kettlebell-deadlift|fi.ql
Soulevé de terre machine|machine-deadlift|fiq.l
Soulevé de terre poulie|cable-deadlift|fi.dq
Soulevé de terre prise d'arraché barre|barbell-snatch-grip-deadlift|fid.ql
Soulevé de terre roumain barre|barbell-romanian-deadlift|fi.l
Soulevé de terre roumain haltères|dumbbell-romanian-deadlift|fi.l
Soulevé de terre roumain kettlebells|kettlebell-romanian-deadlift|fi.l
Soulevé de terre roumain Smith machine|smith-machine-romanian-deadlift|fi.l
Soulevé de terre Smith machine|smith-machine-deadlift|fi.ql
Soulevé de terre sumo barre|barbell-sumo-deadlift|fq.il
Soulevé de terre sumo high pull barre|barbell-sumo-deadlift-high-pull|fiz.ed
Soulevé de terre sur une jambe au poids du corps|bodyweight-single-leg-deadlift|fi.l
Soulevé de terre sur une jambe barre|barbell-single-leg-deadlift|fi.l
Soulevé de terre sur une jambe haltères|dumbbell-single-leg-deadlift|fi.l
Soulevé de terre sur une jambe kettlebell|kettlebell-single-leg-deadlift|fi.l
Soulevé de terre trap bar|trap-bar-deadlift|fiq.l
Soulevé de terre valise barre|barbell-suitcase-deadlift|f.ql
Spanish squat élastique|band-spanish-squat|q.f
Spider curl barre|barbell-spider-curl|b.v
Spider curl barre EZ|ez-bar-spider-curl|b.v
Spider curl haltères|dumbbell-spider-curl|b.v
Spider curl inversé haltères|dumbbell-reverse-spider-curl|bv
Spider curl marteau haltères|dumbbell-hammer-spider-curl|bv
Spider curl unilatéral haltère|dumbbell-single-arm-spider-curl|b.v
Split squat|split-squat|qf.i
Split squat barre|barbell-split-squat|qf.i
Split squat haltères|dumbbell-split-squat|qf.i
Spoto press barre|barbell-spoto-press|p.te
Sprint|sprint|fiq*
Squat à genoux barre|barbell-kneeling-squat|f.i
Squat au mur avec ballon|stability-ball-wall-squat|qf.i
Squat au poids du corps|bodyweight-squat|qf
Squat avant barre|barbell-front-squat|qf.d
Squat avant haltères|dumbbell-front-squat|qf.d
Squat avant kettlebells|kettlebell-front-squat|qf.d
Squat avant Smith machine|smith-machine-front-squat|qf
Squat barre|barbell-back-squat|qf.l
Squat barre avec pause|barbell-pause-squat|qf.l
Squat barre basse|barbell-low-bar-back-squat|qf.l
Squat barre pieds serrés|barbell-narrow-stance-squat|qf.l
Squat bras levés|squat-to-overhead-reach|fq.ed*
Squat élastique|band-squat|qf
Squat et curl haltères|dumbbell-squat-to-curl|bfq.i
Squat et rowing élastique|band-squat-to-row|qd.bf
Squat et rowing poulie|cable-squat-to-row|qd.bf
Squat Frankenstein barre|barbell-frankenstein-squat|qf.d
Squat haltères|dumbbell-squat|qf.i
Squat landmine|barbell-landmine-squat|qf.d
Squat profond maintenu|deep-squat-hold|mf.qi*
Squat sandbag contre la poitrine|sandbag-bear-hug-squat|qf.d
Squat sauté|jump-squat|qf.i
Squat sauté barre|barbell-jump-squat|qf.i
Squat sauté haltères|dumbbell-jump-squat|qf.i
Squat Smith machine|smith-machine-squat|qf
Squat sumo au poids du corps|bodyweight-sumo-squat|qf.i
Squat sumo barre|barbell-sumo-squat|qf.l
Squat sumo haltère|dumbbell-sumo-squat|qf.il
Squat sumo Smith machine|smith-machine-sumo-squat|qf.i
Squat sur Bosu|bosu-ball-squat|qf
Squat thrust|squat-thrust|afq.ep
Stalder press|stalder-press|e.t
Stir the pot sur ballon|stability-ball-stir-the-pot|ao.ep
Straddle planche (gymnastique)|straddle-planche|ae.tp*
Superman|superman|lf.di
Superman maintenu|superman-hold|lf.di*
Supination de l'avant-bras haltère|dumbbell-forearm-supination|v.b
Suspension active à la barre|active-hang|dv.z*
Suspension bras fléchis à la barre|flexed-arm-hang|db.v*
Suspension passive à la barre|dead-hang|v*
Svend press disque|plate-svend-press|p.te
Swing américain kettlebell|kettlebell-american-swing|fi.el
Swing kettlebell|kettlebell-swing|fi.l
Swing unilatéral kettlebell|kettlebell-single-arm-swing|fi.l
Talons-fesses|butt-kick|mi.qf*
Tate press haltères|dumbbell-tate-press|t
Thruster barre|barbell-thruster|efq.t
Thruster kettlebells|kettlebell-thruster|efq.t
Tirage bras tendus incliné poulie|cable-incline-straight-arm-pulldown|d.tp
Tirage d'arraché barre|barbell-snatch-pull|fqz.il
Tirage d'épaulé barre|barbell-clean-pull|fqz.il
Tirage de traîneau|sled-pull|d.bf*
Tirage horizontal poulie prise large|cable-seated-wide-grip-row|d.be
Tirage horizontal unilatéral poulie|cable-seated-single-arm-row|d.be
Tirage menton barre|barbell-upright-row|ez.b
Tirage menton barre EZ|ez-bar-upright-row|ez.b
Tirage menton barre prise large|barbell-wide-grip-upright-row|ez.b
Tirage menton haltères|dumbbell-upright-row|ez.b
Tirage menton poulie|cable-upright-row|ez.b
Tirage menton Smith machine|smith-machine-upright-row|ez.b
Tirage menton unilatéral haltère|dumbbell-single-arm-upright-row|ez.b
Tirage vertical alterné|alternating-lat-pulldown|d.b
Tirage vertical élastique prise serrée|band-close-grip-pulldown|d.b
Tirage vertical élastique prise supination|band-reverse-grip-pulldown|d.b
Tirage vertical machine|machine-lat-pulldown|d.b
Tirage vertical machine prise supination|machine-reverse-grip-lat-pulldown|d.b
Tirage vertical prise supination|reverse-grip-lat-pulldown|d.b
Tirage vertical unilatéral à genoux élastique|band-kneeling-single-arm-pulldown|d.b
Tirage vertical unilatéral machine|machine-single-arm-lat-pulldown|d.b
Tirage vertical unilatéral poulie|cable-single-arm-lat-pulldown|d.b
Torsion du dos allongé|lying-spinal-twist|o*
Torsion du dos assis|seated-spine-twist|o.l*
Toucher de pied en position de crabe|crab-toe-touch|o.tf
Toucher de pieds alterné debout|alternating-side-toe-touch|o.d*
Toucher de talons alterné|alternating-heel-touch|o
Tour du monde haltères|dumbbell-around-the-world|e.p
Traction à un bras|single-arm-pull-up|d.b
Traction à un bras lestée|weighted-single-arm-pull-up|d.b
Traction archer|archer-pull-up|d.be
Traction assistée à l'élastique|band-assisted-pull-up|d.b
Traction assistée machine|assisted-pull-up|d.b
Traction au sternum|sternum-chin-up|d.be
Traction australienne|inverted-row|d.be
Traction australienne genoux fléchis|bent-knee-inverted-row|d.be
Traction avec élan|kipping-pull-up|d.b
Traction en L-sit|l-sit-pull-up|da.b
Traction gorille|gorilla-chin-up|da.b
Traction négative|negative-pull-up|d.b
Traction nuque|behind-the-neck-pull-up|d.b
Traction poitrine à la barre|chest-to-bar-pull-up|d.be
Traction prise large|wide-grip-pull-up|d.b
Traction prise mixte|mixed-grip-pull-up|d.b
Traction prise neutre assistée machine|assisted-neutral-grip-pull-up|d.b
Traction prise neutre serrée|close-grip-neutral-grip-pull-up|d.b
Traction pronation|pull-up|d.b
Traction scapulaire|scapular-pull-up|dz.v
Traction supination|chin-up|d.v
Traction supination à un bras|single-arm-chin-up|db.v
Traction supination assistée machine|assisted-chin-up|d.v
Traction supination lestée|weighted-chin-up|d.v
Traction supination prise serrée|close-grip-chin-up|d.v
Traîneau tiré en marche arrière|backward-sled-drag|q.f*
Traîneau tiré en marche avant|forward-sled-drag|fiq.a*
V-sit|v-sit|a.te*
V-up|v-up|a
V-up alterné élastique|band-alternating-v-up|a.o
V-up élastique|band-v-up|a
V-up médecine-ball|medicine-ball-v-up|a
Vélo d'appartement|stationary-bike|fq.i*
Vélo elliptique|elliptical|fq.i*
Woodchop élastique|band-woodchop|o.e
Woodchop haltère|dumbbell-woodchop|o.e
Woodchop poulie de bas en haut|cable-low-to-high-woodchop|o.a
Woodchop poulie de haut en bas|cable-high-to-low-woodchop|o.a
Y-fly TRX|suspension-y-fly|ezd.a
Y-raise élastique|band-y-raise|z.ep
Y-raise sur le ventre|prone-y-raise|zd.e
Z press barre|barbell-z-press|e.td
Zercher squat barre|barbell-zercher-squat|qf.bd
`;

/**
 * Les exercices déjà faits avant la bibliothèque, sous le nom que porte leur historique. L'animation
 * seule : leurs muscles restent ceux des règles de l'app (`muscleMapping.ts`), l'historique ne se
 * recalcule pas. Dix portent les leurs, parce que ces règles n'en trouvaient aucun.
 */
export const PRACTISED = `
Abducteur machine|machine-hip-abduction|f
Back extension|back-extension
Back extension haltère|weighted-back-extension
Bayesian Curl|cable-bayesian-curl
câble curl marteau with rope|cable-hammer-curl
câble shrug|cable-shrug
Chaise|wall-sit
Chest incliné|machine-incline-chest-press
Chest press|machine-chest-press
Chest press - debout|machine-standing-chest-press
Crunch poulie haute|cable-kneeling-crunch
Curl barre droite|barbell-curl
Curl barre EZ|ez-bar-curl
Curl barre EZ poulie|cable-curl
Curl câble basse poulie|cable-curl
Curl corde poulie basse|cable-hammer-curl
Curl haltères|dumbbell-curl
curl inversé à la poulie basse|cable-reverse-curl
Curl inversé Circle|cable-reverse-curl
Curl inversé haltères|dumbbell-reverse-curl
Curl marteau haltères|dumbbell-hammer-curl
Curl poignet haltères|dumbbell-wrist-curl
Curl poignet inversé haltères|dumbbell-reverse-wrist-curl
Curl poulie unilatéral|cable-single-arm-curl
Développé convergent à la poulie|cable-standing-chest-press|p.te
Developpé couché haltère serré|dumbbell-close-grip-bench-press
Développé couché haltères|dumbbell-bench-press
Développé décliné|dumbbell-decline-bench-press
développé incliné convergent|machine-incline-chest-press
Développé incliné haltères|dumbbell-incline-bench-press
Développé militaire barre|barbell-overhead-press
Développé militaire haltères|dumbbell-shoulder-press
Dips|chest-dip
Dumbbell Push Press|dumbbell-push-press
Ecarté à la poulie vis à vis|cable-standing-chest-fly
Écarté couché haltères|dumbbell-fly
Écarté incliné haltères|dumbbell-incline-fly
Écarte poulie basse|cable-low-to-high-fly
Ecarté poulie haute|cable-high-to-low-fly
Élévation frontale épaule|cable-front-raise
Élévation frontale unilatérale|cable-front-raise
Élévation latéral poulie|cable-lateral-raise|e
Élévation latérale haltère|dumbbell-lateral-raise
Élévations latérales câble|cable-lateral-raise|e
Élévations latérales haltères|dumbbell-lateral-raise|e
Extension des triceps à la poulie haute, dos à la poulie|cable-overhead-triceps-extension
Extension dos|back-extension|l.fi
Extension triceps au-dessus de la tête|cable-overhead-triceps-extension
Extension triceps câble barre droite|cable-triceps-pushdown
Extension triceps câble corde|cable-rope-triceps-pushdown
Extension triceps haltère nuque|dumbbell-overhead-triceps-extension
Extension triceps poulie haute|cable-triceps-pushdown
Extension tricepsà la poulie unilatéral|cable-single-arm-triceps-pushdown
Extension unilatérale poulie haute|cable-single-arm-triceps-pushdown|t
Face pull câble|cable-face-pull
Farmer’s Carry|dumbbell-farmers-walk
Fente avant haltères|dumbbell-forward-lunge
haltère assis palms up wrist curl|dumbbell-wrist-curl
haltère biceps curl inversé|dumbbell-reverse-curl
haltère incliné y raise|dumbbell-incline-y-raise
haltère inversé wrist curl|dumbbell-reverse-wrist-curl
leg extension 3 secondes|leg-extension
Leg extension isométrique|leg-extension
Leg extension machine|leg-extension
Oiseau haltères|dumbbell-reverse-fly
Oiseau poulie|cable-high-reverse-fly
Pompes|push-up
Pull over poulie haute|cable-straight-arm-pulldown
Pushdown corde|cable-rope-triceps-pushdown
Relevé de jambes suspendu|hanging-leg-raise|a
reverse butterfly|reverse-pec-deck-fly
Romanian deadlift|barbell-romanian-deadlift
Rotation externe de l’épaule à la poulie|cable-standing-shoulder-external-rotation
Rotation interne de l’épaule|cable-seated-shoulder-internal-rotation
Rowing barre|barbell-bent-over-row
Rowing haltère unilatéral|dumbbell-single-arm-row
Rowing machine poignée V|machine-seated-close-grip-row
Rowing t bar|barbell-t-bar-row
Rowing T-barre|barbell-t-bar-row
Rowing unilatéral poulie|cable-seated-single-arm-row
Russian twist|russian-twist
Shoulder press|machine-shoulder-press
Shrug altère|dumbbell-shrug
thruster haltère|dumbbell-thruster|qfe.t
Tirage horizontal assis poitrine|cable-seated-row
Tirage horizontal câble|cable-seated-row
Tirage nuque|behind-the-neck-lat-pulldown
Tirage poitrine prise neutre à la machine|neutral-grip-lat-pulldown
Tirage vertical croisé à la poulie|cable-crossover-lat-pulldown
Tirage vertical gym80|machine-lat-pulldown
Tirage vertical poignée large|lat-pulldown
Tirage vertical poignée serrée|neutral-grip-lat-pulldown
Traction anneau pronation|ring-pull-up
Traction anneau supination|ring-pull-up
Traction lestée|weighted-pull-up
Traction prise neutre|neutral-grip-pull-up
Wall Balls|medicine-ball-squat-throw-to-wall
Wheel rollout|ab-wheel-rollout|a
Woodchop poulie|cable-high-to-low-woodchop
Wrist curl à la poulie basse|cable-wrist-curl
Y-Raise poulie|cable-y-raise
`;
