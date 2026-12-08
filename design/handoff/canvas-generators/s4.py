from mapgen5 import *

c = LIGHT5
INK, MUTED = c['ink'], c['muted']

d1 = dropdown(c, 'ist', [
    ('Time zone codes', [('zone', 'IST · India Standard Time', 'UTC+5:30 · Asia/Kolkata', '8:30 PM', 5.5, True),
                         ('zone', 'IST · Israel Standard Time', 'UTC+2 · Asia/Jerusalem', '5:00 PM', 2, False),
                         ('zone', 'IST · Irish Standard Time', 'Ireland summer time · not in use 7 Dec', '—', 0, False)]),
    ('Cities', [('city', 'Istanbul', 'Türkiye · TRT UTC+3', '6:00 PM', None, False)]),
    ('Countries', [('country', 'Israel', 'One zone · IST UTC+2', '5:00 PM', None, False)])], 'ts4-a')

d2 = dropdown(c, 'aus', [
    ('Countries', [('country', 'Australia', '5 zones on 7 Dec · pick one or add all', '▾', None, True),
                   ('zone', '↳ AEDT · Sydney, Melbourne', 'UTC+11 · summer time', '2:00 AM Tue', 11, False),
                   ('zone', '↳ ACDT · Adelaide', 'UTC+10:30 · summer time', '1:30 AM Tue', 10.5, False),
                   ('zone', '↳ AEST · Brisbane', 'UTC+10 · no summer time', '1:00 AM Tue', 10, False),
                   ('zone', '↳ ACST · Darwin', 'UTC+9:30', '12:30 AM Tue', 9.5, False),
                   ('zone', '↳ AWST · Perth', 'UTC+8', '11:00 PM', 8, False)]),
    ('Cities', [('city', 'Austin', 'Texas, United States · CST UTC−6', '9:00 AM', None, False)])], 'ts4-b')

d3 = dropdown(c, '+5:30', [
    ('Time zone codes', [('zone', 'IST · India Standard Time', 'UTC+5:30 · Asia/Kolkata', '8:30 PM', 5.5, True)]),
    ('Countries', [('country', 'India', 'One zone · IST', '8:30 PM', None, False), ('country', 'Sri Lanka', 'One zone · UTC+5:30', '8:30 PM', None, False)]),
    ('Cities', [('city', 'Kolkata', 'India · IST', '8:30 PM', None, False), ('city', 'Mumbai', 'India · IST', '8:30 PM', None, False), ('city', 'Colombo', 'Sri Lanka · UTC+5:30', '8:30 PM', None, False)])], 'ts4-c')


def col(title, sub, d):
    return f'<section style="flex: 1 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 10px"><h2 style="margin: 0; font-size: 20px; font-weight: 900">{title}</h2><p style="margin: 0; font-size: 14px; font-weight: 700; color: {MUTED}">{sub}</p>{d}</section>'


legend = f'''<div style="display: flex; flex-wrap: wrap; gap: 26px; align-items: center; padding: 18px 22px; border-radius: 28px; background: #FFFFFF">
<span style="display: flex; align-items: center; gap: 10px; font-weight: 800">{zone_glyph(5.5, 34, fg=c["accent"], ring="#FFFFFF")}Time zone code · mini globe shows its slice</span>
<span style="display: flex; align-items: center; gap: 10px; font-weight: 800"><span style="width: 34px; height: 34px; border-radius: 12px; background: {c["chip"]}; display: grid; place-items: center">{PIN}</span>City · picks its zone for the date</span>
<span style="display: flex; align-items: center; gap: 10px; font-weight: 800"><span style="width: 34px; height: 34px; border-radius: 12px; background: {c["chip"]}; display: grid; place-items: center">{FLAG}</span>Country · expands if it has several zones</span>
</div>'''

rules = ''.join(f'<li style="padding: 4px 0">{r}</li>' for r in [
    'Codes resolve for the chosen date: typing AEST in December offers AEDT for Sydney, AEST for Brisbane.',
    'Ambiguous codes show every meaning, most used first; the first one is chosen on Enter.',
    'Fuzzy matching on codes, cities, countries, offsets (+5:30) and IANA names (Asia/Kolkata).',
    'The right column is the time there now, so you can tell the matches apart at a glance.',
    'Clicking a slice on the map adds that slice’s most common code; the chip can be changed after.'])

body = f'''<div style="min-height: 1100px; box-sizing: border-box; padding: 32px clamp(16px, 3vw, 40px) 40px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 22px">
{GLAND}
<div><h1 style="margin: 0; font-size: 34px; font-weight: 900">One search box: codes, cities, countries</h1><p style="margin: 6px 0 0; font-size: 16px; font-weight: 700; color: {MUTED}">Each result says what kind of thing it is, its full name, and the time there now.</p></div>
{legend}
<div style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">{col("Ambiguous code", "“ist” has three meanings", d1)}{col("Country with several zones", "“aus” expands Australia", d2)}{col("Offset", "“+5:30” finds every match", d3)}</div>
<ul style="margin: 0; padding: 18px 22px 18px 40px; border-radius: 28px; background: #FFFFFF; font-size: 15px; line-height: 1.5; font-weight: 700; color: #33496B">{rules}</ul>
</div>'''

write('SearchSheet.dc.html', page('Time Finder — S4 · Search results', 'family=Nunito:wght@600;700;800;900', body, 1440, 1100))
