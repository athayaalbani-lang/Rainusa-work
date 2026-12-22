"""Build the offline Letter backgrounds from Rainusa's two reference PDFs."""
import argparse
from pathlib import Path
import pymupdf as pdf

out = Path(__file__).resolve().parent / 'renderer' / 'assets'
boxes = {
    'quotation': [(64,115,250,121),(65,135,250,140),(87,164,260,168),
                  (87,179,260,184),(65,307,580,656)],
    'approval': [(155,149,340,154),(155,226,490,230)],
    'billing': [(116,172,310,177),(115,188,310,192),(453,172,560,177),
                (453,188,560,192),(86,280,572,415),(480,428,570,434),
                (86,449,570,454)]
}

def prepare(page, name):
    assert tuple(page.rect) == (0,0,612,792)
    for box in boxes[name]:
        page.add_redact_annot(box, fill=False)
    x, y = (432, 73) if name == 'billing' else (438, 69)
    page.add_redact_annot((x, y-7, 522, y-2), fill=False)
    page.apply_redactions(images=0, graphics=1)
    page.insert_text((x, y), '0811 7708 876', fontname='hebo', fontsize=11, color=(0,0,1))
    svg = page.get_svg_image(text_as_path=True)
    (out / (name+'.svg')).write_text(svg,encoding='utf8')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('quote')
    parser.add_argument('invoice')
    args = parser.parse_args()
    with pdf.open(args.quote) as quote, pdf.open(args.invoice) as invoice:
        prepare(quote[0], 'quotation')
        prepare(quote[1], 'approval')
        prepare(invoice[0], 'billing')
