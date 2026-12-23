// ---------------------------------------------------------------------------
// Tells the model which pictures exist and how to ask for one. Every kind here
// except "illustration" is drawn by our own code from the values given, so the
// picture always shows exactly what the question says.
// ---------------------------------------------------------------------------

export const PICTURE_GUIDE = `## Pictures
A question may carry one picture:
"image": { "kind": "...", "prompt": "field: value; field: value", "alt": "what the child sees, without giving the answer" }
Our program draws the picture from the fields. It is printed in black and white. Use only these kinds and only these fields.

Data
- pictogram — "title: Books read; key: 1 icon = 2 books; data: Asha=6, Ravi=9, Meera=4". Each value must be a whole number of icons or end in a half icon.
- bar_chart — "title: Pets; xLabel: Pet; yLabel: Number of children; data: Dog=8, Cat=6, Fish=3". The numbers are NOT printed on the bars; the child reads the scale.
- tally_chart — "title: Traffic; data: Car=12, Bus=4; totals: blank". Use "totals: show" only if the child is not asked for a total.
- number_line — "min: 0; max: 100; step: 10; markers: 40, 70; labels: ends". "labels: ends" prints only the first and last number; "labels: all" prints every number. Markers are shown as arrows A, B, C.
- scale — "unit: °C; min: 0; max: 50; step: 5; reading: 35". A thermometer. The reading is not printed.
- clock — "times: 3:45, 7:10". Clock faces lettered A, B, C.
- fraction — "shapes: bar 8/3, circle 4/1". Total parts / shaded parts, lettered A, B, C.

Order and process
- flowchart — one step on each line, in order:
  "start: Start\\nprocess: Pick a number\\ndecision: Is it more than 10? | yes: Say Big | no: Say Small\\nend: Stop"
  A branch may also jump back: "decision: Is the cup full? | yes: next | no: back to 2" (2 = the second line). Write "[A]" as a step's text to print an empty box marked A for the child to fill.
- chain — "items: grass, grasshopper, [A], snake; shape: line". Boxes joined by arrows. "shape: cycle" joins the last to the first. "[A]" prints an empty box marked A.
- grid_path — "rows: 5; cols: 6; start: 1:1; end: 4:5; path: 1:1, 1:2, 2:2; blocked: 3:3; showPath: no". row:col from the top left. Every step of path must touch the one before it, begin at start and finish at end. Use "showPath: yes" only if the child is asked to write the steps for a path that is drawn.
- scratch_blocks — one block on each line, two spaces before a block that sits inside another, "end" closes it:
  "when green flag clicked\\nrepeat 4\\n  move 100 steps\\n  turn right 90 degrees\\nend"
  Works for Scratch and for MakeCode ("on button A pressed").

Computing
- device_identification — "devices: printer, microphone, speaker; labels: letters". Devices you may use: desktop computer, laptop, tablet, smartphone, monitor, keyboard, mouse, printer, scanner, speaker, headphones, microphone, webcam, projector, router, server, usb drive, camera, smartwatch, game controller, barcode scanner. "labels" is letters, blank (empty box to write in) or names.
- network_diagram — "centre: router; devices: laptop ~, desktop computer -, printer -; labels: letters". "~" is a wireless link, "-" is a cable.
- standalone_vs_networked — "panels: desktop computer | laptop ~ router | desktop computer - printer". Two to four separate set-ups lettered A, B, C. Use it to compare set-ups of any kind.
- microbit_device — "target: button A". An arrow points to that part. Parts: button A, button B, LED display, edge connector, USB port, reset button.
- electronic_form — "title: Club form; question: Which clubs do you like?; options: Chess, Art, Music; kind: tick; field: Your name". "kind" is tick (many answers) or radio (one answer).

Anything else
- illustration — "scene: a bean plant with roots, stem, two leaves and one flower, seen from the side". A line drawing with NO words in it. Use it only when no kind above fits and the child must look at the picture to answer. Never more than 2 in a paper.

Picture rules
- Add a picture only when the child needs it to answer. The question text must send the child to it ("Look at the bar chart.").
- Everything the question asks about must be in the picture's fields, and the numbers must agree.
- The picture must not show the answer. If the child has to name things, use letters or blank labels.
- Letters on a picture (A, B, C) are there to be used in the question. In a multiple choice question use "labels: names", or set-ups without choices named A to D, so the letters are never confused with the choices.
- Never send the child to a picture, page or activity in the book.`;
