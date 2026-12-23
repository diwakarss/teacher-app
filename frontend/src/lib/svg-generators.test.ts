import { describe, it, expect } from 'vitest';
import {
  generatePictogram,
  generateBarChart,
  generateNumberLine,
  generateTallyChart,
  generateScratchBlocksSvg,
  parseScratchBlocksPrompt,
  generateGridPath,
  generateSvgFromPrompt,
  chartStep,
  PictureError,
} from './svg-generators';

describe('pictures tell the truth and do not give the answer away', () => {
  it('draws half an icon for half the key, and refuses other parts', () => {
    const draw = (value: number) => generatePictogram({ title: 'T', key: '1 icon = 4 books', data: [{ label: 'A', value }] });
    expect(draw(6)).toContain('<path');
    expect(() => draw(5)).toThrow(PictureError);
  });

  it('does not print the values on the bars', () => {
    const svg = generateSvgFromPrompt('bar_chart', 'title: T; xLabel: Pet; yLabel: Children; data: Dog=13, Cat=4');
    expect(svg).not.toContain('>13<'); // halfway between 12 and 14
  });

  it('refuses bars that a child could not read off the scale', () => {
    expect(() => chartStep([37, 91.3])).toThrow(PictureError);
    expect(chartStep([30, 45])).toBe(5);
  });

  it('can leave tally totals for the child', () => {
    expect(generateSvgFromPrompt('tally_chart', 'title: T; data: Car=12; totals: blank')).not.toContain('>12<');
    expect(generateSvgFromPrompt('tally_chart', 'title: T; data: Car=12')).toContain('>12<');
  });

  it('hides the path when the child has to find it', () => {
    const base = 'rows: 3; cols: 3; start: 1:1; end: 1:3; path: 1:1, 1:2, 1:3';
    expect(generateSvgFromPrompt('grid_path', `${base}; showPath: no`)).not.toContain('#d1d5db');
    expect(() => generateSvgFromPrompt('grid_path', 'rows: 3; cols: 3; start: 1:1; end: 1:3; path: 1:1, 1:3')).toThrow('jumps');
  });

  it('refuses a device it cannot draw', () => {
    expect(() => generateSvgFromPrompt('device_identification', 'devices: printer, toaster; labels: letters')).toThrow('toaster');
  });

  it('draws both branches of a decision, and a loop', () => {
    const svg = generateSvgFromPrompt('flowchart', 'start: Start\nprocess: Fill cup\ndecision: Is it full? | yes: next | no: back to 2\nprocess: [A]\nend: Stop');
    expect(svg).toContain('>Yes<');
    expect(svg).toContain('>No<');
    expect(svg).toContain('>A<');
    expect(() => generateSvgFromPrompt('flowchart', 'start: Start\ndecision: Is it full? | yes: next\nend: Stop')).toThrow('both yes and no');
  });

  it('draws if and else as one block', () => {
    const config = parseScratchBlocksPrompt('if touching edge? then\n  say Ouch\nelse\n  move 10 steps\nend\nstop all');
    expect(config.blocks).toHaveLength(2);
    expect(config.blocks[0].elseChildren).toHaveLength(1);
  });

  it('still draws the pictures of papers saved with the older kinds', () => {
    const old: [Parameters<typeof generateSvgFromPrompt>[0], string][] = [
      ['network_diagram', 'DEVICE_COUNT=3; DEVICE_LIST=desktop computer, laptop, printer'],
      ['network_diagram_labeled', 'DEVICE_COUNT=2; DEVICE_LIST=printer, laptop'],
      ['device_identification', 'DEVICE_COUNT=2; DEVICE_DESCRIPTIONS=desktop computer with monitor and keyboard, inkjet printer with paper tray'],
      ['standalone_vs_networked', ''], ['wired_vs_wireless', ''],
      ['microbit_device', 'TARGET_COMPONENT=button A'],
      ['electronic_form', 'QUESTION_TEXT=What do you have?; OPTION_COUNT=2; OPTION_LIST=Pencils, Ruler; FIELD_LABEL=How many?'],
      ['makecode_blocks_ai', 'BLOCK_SEQUENCE=on button A pressed\\n  show string Hello'],
      ['flowchart', 'FLOWCHART_STEPS=START → Process: Get a number → Decision: Is number > 10? → Yes: Process: Print Big → END; No: Process: Print Small → END'],
    ];
    for (const [kind, prompt] of old) expect(generateSvgFromPrompt(kind, prompt)).toContain('<svg');
  });
});

describe('generatePictogram', () => {
  it('returns valid SVG with title and data', () => {
    const svg = generatePictogram({
      title: 'Favourite Fruits',
      key: '1 icon = 2 students',
      data: [
        { label: 'Apple', value: 6 },
        { label: 'Banana', value: 4 },
      ],
    });
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
    expect(svg).toContain('Favourite Fruits');
    expect(svg).toContain('Apple');
    expect(svg).toContain('Banana');
    expect(svg).toContain('1 icon = 2 students');
  });

  it('renders correct number of icons based on key', () => {
    const svg = generatePictogram({
      title: 'Test',
      key: '1 icon = 2',
      data: [{ label: 'A', value: 6 }],
    });
    // 6 / 2 = 3 circles
    const circles = (svg.match(/<circle/g) || []).length;
    expect(circles).toBe(3);
  });

  it('supports star and square shapes', () => {
    const star = generatePictogram({
      title: 'Test',
      key: '1 icon = 1',
      data: [{ label: 'A', value: 2 }],
      iconShape: 'star',
    });
    expect(star).toContain('<polygon');

    const square = generatePictogram({
      title: 'Test',
      key: '1 icon = 1',
      data: [{ label: 'A', value: 2 }],
      iconShape: 'square',
    });
    expect(square).toContain('<rect');
  });
});

describe('generateBarChart', () => {
  it('returns valid SVG with bars', () => {
    const svg = generateBarChart({
      title: 'Monthly Sales',
      xLabel: 'Month',
      yLabel: 'Sales',
      data: [
        { label: 'Jan', value: 10 },
        { label: 'Feb', value: 20 },
        { label: 'Mar', value: 15 },
      ],
    });
    expect(svg).toContain('<svg');
    expect(svg).toContain('Monthly Sales');
    expect(svg).toContain('Jan');
    expect(svg).toContain('Feb');
    expect(svg).toContain('Mar');
  });

  it('includes axis labels', () => {
    const svg = generateBarChart({
      title: 'Test',
      xLabel: 'Category',
      yLabel: 'Count',
      data: [{ label: 'A', value: 5 }],
    });
    expect(svg).toContain('Category');
    expect(svg).toContain('Count');
  });

  it('supports horizontal orientation', () => {
    const svg = generateBarChart({
      title: 'Test',
      xLabel: 'X',
      yLabel: 'Y',
      data: [{ label: 'A', value: 10 }],
      orientation: 'horizontal',
    });
    expect(svg).toContain('<svg');
    expect(svg).toContain('A');
  });
});

describe('generateNumberLine', () => {
  it('returns valid SVG with tick marks', () => {
    const svg = generateNumberLine({ min: 0, max: 10, step: 1 });
    expect(svg).toContain('<svg');
    expect(svg).toContain('0');
    expect(svg).toContain('10');
  });

  it('renders markers as dots', () => {
    const svg = generateNumberLine({
      min: 0,
      max: 20,
      step: 2,
      markers: [4, 8, 14],
    });
    const circles = (svg.match(/<circle/g) || []).length;
    expect(circles).toBe(3);
  });

  it('renders jump arrows', () => {
    const svg = generateNumberLine({
      min: 0,
      max: 10,
      step: 1,
      arrows: [{ from: 2, to: 5, label: '+3' }],
    });
    expect(svg).toContain('<path');
    expect(svg).toContain('+3');
  });
});

describe('generateTallyChart', () => {
  it('returns valid SVG with tally marks', () => {
    const svg = generateTallyChart({
      title: 'Favourite Colors',
      data: [
        { label: 'Red', tally: 7 },
        { label: 'Blue', tally: 12 },
      ],
    });
    expect(svg).toContain('<svg');
    expect(svg).toContain('Favourite Colors');
    expect(svg).toContain('Red');
    expect(svg).toContain('Blue');
    expect(svg).toContain('7');
    expect(svg).toContain('12');
  });
});

describe('generateSvgFromPrompt', () => {
  it('parses pictogram prompt', () => {
    const svg = generateSvgFromPrompt(
      'pictogram',
      'title: Favourite Fruits; key: 1 icon = 2 students; data: Apple=6, Banana=8',
    );
    expect(svg).toContain('Favourite Fruits');
    expect(svg).toContain('Apple');
    expect(svg).toContain('Banana');
  });

  it('parses bar chart prompt', () => {
    const svg = generateSvgFromPrompt(
      'bar_chart',
      'title: Rainfall; xLabel: Month; yLabel: mm; data: Jan=30, Feb=20',
    );
    expect(svg).toContain('Rainfall');
    expect(svg).toContain('Jan');
  });

  it('parses number line prompt', () => {
    const svg = generateSvgFromPrompt(
      'number_line',
      'min: 0; max: 20; step: 2; markers: 4, 8, 14',
    );
    expect(svg).toContain('<svg');
    const circles = (svg.match(/<circle/g) || []).length;
    expect(circles).toBe(3);
  });

  it('parses tally chart prompt', () => {
    const svg = generateSvgFromPrompt(
      'tally_chart',
      'title: Survey; data: Red=7, Blue=12, Green=3',
    );
    expect(svg).toContain('Survey');
    expect(svg).toContain('Red');
  });

  it('handles missing fields gracefully', () => {
    const svg = generateSvgFromPrompt('pictogram', 'data: A=3, B=5');
    expect(svg).toContain('<svg');
    expect(svg).toContain('Pictogram'); // default title
  });

  it('parses scratch blocks prompt', () => {
    const svg = generateSvgFromPrompt(
      'scratch_blocks',
      'when green flag clicked\nmove 100 steps\nturn right 90 degrees',
    );
    expect(svg).toContain('<svg');
    expect(svg).toContain('when green flag clicked');
    expect(svg).toContain('move 100 steps');
  });

  it('parses grid path prompt', () => {
    const svg = generateSvgFromPrompt(
      'grid_path',
      'rows: 4; cols: 4; start: 1:1; end: 4:4; path: 1:1, 1:2, 2:2, 3:2, 3:3, 4:3, 4:4',
    );
    expect(svg).toContain('<svg');
    expect(svg).toContain('Start');
    expect(svg).toContain('Stop');
  });
});

describe('generateScratchBlocksSvg', () => {
  it('renders simple block sequence', () => {
    const config = parseScratchBlocksPrompt(
      'when green flag clicked\nmove 100 steps\nturn right 90 degrees\nstop all',
    );
    const svg = generateScratchBlocksSvg(config);
    expect(svg).toContain('<svg');
    expect(svg).toContain('when green flag clicked');
    expect(svg).toContain('move 100 steps');
    expect(svg).toContain('stop all');
  });

  it('renders C-shaped repeat block with children', () => {
    const config = parseScratchBlocksPrompt(
      'when green flag clicked\nrepeat 4\n  move 100 steps\n  turn right 90 degrees\nend',
    );
    expect(config.blocks).toHaveLength(2); // hat + repeat
    expect(config.blocks[1].children).toHaveLength(2);
    const svg = generateScratchBlocksSvg(config);
    expect(svg).toContain('repeat 4');
    expect(svg).toContain('move 100 steps');
  });

  it('detects block types correctly', () => {
    const config = parseScratchBlocksPrompt(
      'when green flag clicked\nmove 10 steps\nsay Hello\nwait 1 seconds\nstop all',
    );
    expect(config.blocks[0].type).toBe('event');
    expect(config.blocks[0].shape).toBe('hat');
    expect(config.blocks[1].type).toBe('motion');
    expect(config.blocks[2].type).toBe('looks');
    expect(config.blocks[3].type).toBe('control');
    expect(config.blocks[4].type).toBe('control');
    expect(config.blocks[4].shape).toBe('cap');
  });
});

describe('generateGridPath', () => {
  it('renders a grid with path cells', () => {
    const svg = generateGridPath({
      rows: 4,
      cols: 4,
      path: [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 1, col: 1 }],
      start: { row: 0, col: 0 },
      end: { row: 1, col: 1 },
    });
    expect(svg).toContain('<svg');
    expect(svg).toContain('Start');
    expect(svg).toContain('Stop');
    // Path cells are shaded in a grey that survives a photocopy
    expect(svg).toContain('#d1d5db');
  });

  it('renders empty grid without path', () => {
    const svg = generateGridPath({ rows: 3, cols: 3 });
    expect(svg).toContain('<svg');
    // All cells white
    expect(svg).not.toContain('#d1d5db');
  });
});

describe('flowchart layout', () => {
  it('joins the No branch below its own box', () => {
    const svg = generateSvgFromPrompt('flowchart', 'start: Start\ndecision: Is it on? | yes: next | no: Switch it on\nprocess: Restart it\nend: Stop');
    // Side box: x=300. The join arrow starts from its middle (x=385) and must begin under the box.
    const side = svg.match(/<rect x="300" y="([\d.]+)" width="170" height="([\d.]+)"/)!;
    const bottom = Number(side[1]) + Number(side[2]);
    const join = svg.match(/<line x1="385" y1="([\d.]+)" x2="180"/)!;
    expect(Number(join[1])).toBeGreaterThan(bottom + 8);
  });
});
