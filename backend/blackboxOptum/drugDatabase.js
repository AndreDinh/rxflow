/**
 * Fake drug formulary.
 *
 * Same idea as ./insuranceDirectory.js: this module simulates a
 * third-party formulary/NDC lookup API (this folder stands in for a
 * vendor like Optum's) rather than being part of RxFlow's own data. A
 * compact, readable list of real generic medication names (drug class,
 * dosage forms, standard strengths, and DEA controlled-substance
 * schedule where applicable) gets expanded at module load time into one
 * catalog row per strength/form — a few hundred rows total, standing in
 * for a real vendor formulary without hand-typing hundreds of object
 * literals.
 *
 * This is general pharmacy reference data (drug class + schedule), not
 * dosing or prescribing guidance, and nothing here is patient-specific —
 * actual patient prescriptions still come from the seeded examples further
 * down in server.js.
 */

const BASE_DRUGS = [
  // Antibiotics
  { name: 'Amoxicillin', class: 'Penicillin antibiotic', forms: ['capsule'], strengths: ['250mg', '500mg', '875mg'] },
  { name: 'Amoxicillin-Clavulanate', class: 'Penicillin antibiotic', forms: ['tablet'], strengths: ['500mg/125mg', '875mg/125mg'] },
  { name: 'Azithromycin', class: 'Macrolide antibiotic', forms: ['tablet'], strengths: ['250mg', '500mg'] },
  { name: 'Ciprofloxacin', class: 'Fluoroquinolone antibiotic', forms: ['tablet'], strengths: ['250mg', '500mg', '750mg'] },
  { name: 'Doxycycline', class: 'Tetracycline antibiotic', forms: ['capsule', 'tablet'], strengths: ['50mg', '100mg'] },
  { name: 'Cephalexin', class: 'Cephalosporin antibiotic', forms: ['capsule'], strengths: ['250mg', '500mg'] },
  { name: 'Clindamycin', class: 'Lincosamide antibiotic', forms: ['capsule'], strengths: ['150mg', '300mg'] },
  { name: 'Metronidazole', class: 'Nitroimidazole antibiotic', forms: ['tablet'], strengths: ['250mg', '500mg'] },
  { name: 'Levofloxacin', class: 'Fluoroquinolone antibiotic', forms: ['tablet'], strengths: ['250mg', '500mg', '750mg'] },
  { name: 'Trimethoprim-Sulfamethoxazole', class: 'Sulfonamide antibiotic', forms: ['tablet'], strengths: ['400mg/80mg', '800mg/160mg'] },
  { name: 'Nitrofurantoin', class: 'Urinary anti-infective', forms: ['capsule'], strengths: ['50mg', '100mg'] },
  { name: 'Clarithromycin', class: 'Macrolide antibiotic', forms: ['tablet'], strengths: ['250mg', '500mg'] },

  // Antihypertensives / cardiovascular
  { name: 'Lisinopril', class: 'ACE inhibitor', forms: ['tablet'], strengths: ['5mg', '10mg', '20mg', '40mg'] },
  { name: 'Losartan', class: 'ARB', forms: ['tablet'], strengths: ['25mg', '50mg', '100mg'] },
  { name: 'Amlodipine', class: 'Calcium channel blocker', forms: ['tablet'], strengths: ['2.5mg', '5mg', '10mg'] },
  { name: 'Metoprolol Tartrate', class: 'Beta blocker', forms: ['tablet'], strengths: ['25mg', '50mg', '100mg'] },
  { name: 'Metoprolol Succinate ER', class: 'Beta blocker', forms: ['extended-release tablet'], strengths: ['25mg', '50mg', '100mg'] },
  { name: 'Hydrochlorothiazide', class: 'Thiazide diuretic', forms: ['tablet'], strengths: ['12.5mg', '25mg'] },
  { name: 'Valsartan', class: 'ARB', forms: ['tablet'], strengths: ['80mg', '160mg', '320mg'] },
  { name: 'Atenolol', class: 'Beta blocker', forms: ['tablet'], strengths: ['25mg', '50mg', '100mg'] },
  { name: 'Carvedilol', class: 'Beta blocker', forms: ['tablet'], strengths: ['3.125mg', '6.25mg', '12.5mg', '25mg'] },
  { name: 'Diltiazem ER', class: 'Calcium channel blocker', forms: ['extended-release capsule'], strengths: ['120mg', '180mg', '240mg'] },
  { name: 'Furosemide', class: 'Loop diuretic', forms: ['tablet'], strengths: ['20mg', '40mg', '80mg'] },
  { name: 'Spironolactone', class: 'Potassium-sparing diuretic', forms: ['tablet'], strengths: ['25mg', '50mg', '100mg'] },
  { name: 'Enalapril', class: 'ACE inhibitor', forms: ['tablet'], strengths: ['5mg', '10mg', '20mg'] },
  { name: 'Ramipril', class: 'ACE inhibitor', forms: ['capsule'], strengths: ['2.5mg', '5mg', '10mg'] },
  { name: 'Irbesartan', class: 'ARB', forms: ['tablet'], strengths: ['75mg', '150mg', '300mg'] },
  { name: 'Clonidine', class: 'Central alpha agonist', forms: ['tablet'], strengths: ['0.1mg', '0.2mg', '0.3mg'] },
  { name: 'Doxazosin', class: 'Alpha blocker', forms: ['tablet'], strengths: ['1mg', '2mg', '4mg', '8mg'] },

  // Lipids
  { name: 'Atorvastatin', class: 'Statin', forms: ['tablet'], strengths: ['10mg', '20mg', '40mg', '80mg'] },
  { name: 'Simvastatin', class: 'Statin', forms: ['tablet'], strengths: ['10mg', '20mg', '40mg'] },
  { name: 'Rosuvastatin', class: 'Statin', forms: ['tablet'], strengths: ['5mg', '10mg', '20mg', '40mg'] },
  { name: 'Pravastatin', class: 'Statin', forms: ['tablet'], strengths: ['10mg', '20mg', '40mg', '80mg'] },
  { name: 'Ezetimibe', class: 'Cholesterol absorption inhibitor', forms: ['tablet'], strengths: ['10mg'] },
  { name: 'Fenofibrate', class: 'Fibrate', forms: ['tablet'], strengths: ['54mg', '145mg'] },

  // Diabetes
  { name: 'Metformin', class: 'Biguanide (antidiabetic)', forms: ['tablet', 'extended-release tablet'], strengths: ['500mg', '850mg', '1000mg'] },
  { name: 'Glipizide', class: 'Sulfonylurea (antidiabetic)', forms: ['tablet'], strengths: ['5mg', '10mg'] },
  { name: 'Glimepiride', class: 'Sulfonylurea (antidiabetic)', forms: ['tablet'], strengths: ['1mg', '2mg', '4mg'] },
  { name: 'Sitagliptin', class: 'DPP-4 inhibitor', forms: ['tablet'], strengths: ['25mg', '50mg', '100mg'] },
  { name: 'Empagliflozin', class: 'SGLT2 inhibitor', forms: ['tablet'], strengths: ['10mg', '25mg'] },
  { name: 'Insulin Glargine', class: 'Long-acting insulin', forms: ['injection pen'], strengths: ['100units/mL'] },
  { name: 'Insulin Lispro', class: 'Rapid-acting insulin', forms: ['injection pen'], strengths: ['100units/mL'] },
  { name: 'Semaglutide', class: 'GLP-1 receptor agonist', forms: ['injection pen'], strengths: ['0.25mg', '0.5mg', '1mg', '2mg'] },
  { name: 'Liraglutide', class: 'GLP-1 receptor agonist', forms: ['injection pen'], strengths: ['0.6mg', '1.2mg', '1.8mg'] },
  { name: 'Pioglitazone', class: 'Thiazolidinedione (antidiabetic)', forms: ['tablet'], strengths: ['15mg', '30mg', '45mg'] },

  // GI / PPIs
  { name: 'Omeprazole', class: 'Proton pump inhibitor', forms: ['capsule'], strengths: ['10mg', '20mg', '40mg'] },
  { name: 'Pantoprazole', class: 'Proton pump inhibitor', forms: ['tablet'], strengths: ['20mg', '40mg'] },
  { name: 'Esomeprazole', class: 'Proton pump inhibitor', forms: ['capsule'], strengths: ['20mg', '40mg'] },
  { name: 'Famotidine', class: 'H2 blocker', forms: ['tablet'], strengths: ['10mg', '20mg', '40mg'] },
  { name: 'Sucralfate', class: 'GI protectant', forms: ['tablet'], strengths: ['1g'] },
  { name: 'Ondansetron', class: 'Antiemetic', forms: ['tablet'], strengths: ['4mg', '8mg'] },
  { name: 'Metoclopramide', class: 'Prokinetic / antiemetic', forms: ['tablet'], strengths: ['5mg', '10mg'] },
  { name: 'Polyethylene Glycol 3350', class: 'Osmotic laxative', forms: ['oral powder'], strengths: ['17g/dose'] },
  { name: 'Docusate Sodium', class: 'Stool softener', forms: ['capsule'], strengths: ['100mg'] },
  { name: 'Loperamide', class: 'Antidiarrheal', forms: ['capsule'], strengths: ['2mg'] },

  // Thyroid
  { name: 'Levothyroxine', class: 'Thyroid hormone', forms: ['tablet'], strengths: ['25mcg', '50mcg', '75mcg', '100mcg', '125mcg'] },
  { name: 'Liothyronine', class: 'Thyroid hormone', forms: ['tablet'], strengths: ['5mcg', '25mcg', '50mcg'] },
  { name: 'Methimazole', class: 'Antithyroid agent', forms: ['tablet'], strengths: ['5mg', '10mg'] },

  // Mental health
  { name: 'Sertraline', class: 'SSRI', forms: ['tablet'], strengths: ['25mg', '50mg', '100mg'] },
  { name: 'Fluoxetine', class: 'SSRI', forms: ['capsule'], strengths: ['10mg', '20mg', '40mg'] },
  { name: 'Escitalopram', class: 'SSRI', forms: ['tablet'], strengths: ['5mg', '10mg', '20mg'] },
  { name: 'Citalopram', class: 'SSRI', forms: ['tablet'], strengths: ['10mg', '20mg', '40mg'] },
  { name: 'Paroxetine', class: 'SSRI', forms: ['tablet'], strengths: ['10mg', '20mg', '40mg'] },
  { name: 'Venlafaxine ER', class: 'SNRI', forms: ['extended-release capsule'], strengths: ['37.5mg', '75mg', '150mg'] },
  { name: 'Duloxetine', class: 'SNRI', forms: ['capsule'], strengths: ['20mg', '30mg', '60mg'] },
  { name: 'Bupropion XL', class: 'Atypical antidepressant', forms: ['extended-release tablet'], strengths: ['150mg', '300mg'] },
  { name: 'Mirtazapine', class: 'Atypical antidepressant', forms: ['tablet'], strengths: ['15mg', '30mg', '45mg'] },
  { name: 'Trazodone', class: 'Serotonin modulator', forms: ['tablet'], strengths: ['50mg', '100mg', '150mg'] },
  { name: 'Amitriptyline', class: 'Tricyclic antidepressant', forms: ['tablet'], strengths: ['10mg', '25mg', '50mg'] },
  { name: 'Quetiapine', class: 'Atypical antipsychotic', forms: ['tablet'], strengths: ['25mg', '100mg', '200mg', '300mg'] },
  { name: 'Risperidone', class: 'Atypical antipsychotic', forms: ['tablet'], strengths: ['0.5mg', '1mg', '2mg'] },
  { name: 'Aripiprazole', class: 'Atypical antipsychotic', forms: ['tablet'], strengths: ['5mg', '10mg', '15mg', '20mg'] },

  // Benzodiazepines — Schedule IV
  { name: 'Lorazepam', class: 'Benzodiazepine', forms: ['tablet'], strengths: ['0.5mg', '1mg', '2mg'], controlled: 'IV' },
  { name: 'Alprazolam', class: 'Benzodiazepine', forms: ['tablet'], strengths: ['0.25mg', '0.5mg', '1mg', '2mg'], controlled: 'IV' },
  { name: 'Diazepam', class: 'Benzodiazepine', forms: ['tablet'], strengths: ['2mg', '5mg', '10mg'], controlled: 'IV' },
  { name: 'Clonazepam', class: 'Benzodiazepine', forms: ['tablet'], strengths: ['0.5mg', '1mg', '2mg'], controlled: 'IV' },
  { name: 'Temazepam', class: 'Benzodiazepine', forms: ['capsule'], strengths: ['7.5mg', '15mg', '30mg'], controlled: 'IV' },
  { name: 'Zolpidem', class: 'Sedative-hypnotic', forms: ['tablet'], strengths: ['5mg', '10mg'], controlled: 'IV' },

  // Opioids — Schedule II/III/IV
  { name: 'Oxycodone', class: 'Opioid analgesic', forms: ['tablet'], strengths: ['5mg', '10mg', '15mg', '20mg'], controlled: 'II' },
  { name: 'Hydrocodone-Acetaminophen', class: 'Opioid analgesic combination', forms: ['tablet'], strengths: ['5mg/325mg', '7.5mg/325mg', '10mg/325mg'], controlled: 'II' },
  { name: 'Morphine Sulfate ER', class: 'Opioid analgesic', forms: ['extended-release tablet'], strengths: ['15mg', '30mg', '60mg'], controlled: 'II' },
  { name: 'Fentanyl Transdermal', class: 'Opioid analgesic', forms: ['patch'], strengths: ['25mcg/hr', '50mcg/hr'], controlled: 'II' },
  { name: 'Codeine-Acetaminophen', class: 'Opioid analgesic combination', forms: ['tablet'], strengths: ['30mg/300mg'], controlled: 'III' },
  { name: 'Tramadol', class: 'Opioid analgesic', forms: ['tablet'], strengths: ['50mg', '100mg'], controlled: 'IV' },
  { name: 'Buprenorphine-Naloxone', class: 'Opioid use disorder treatment', forms: ['sublingual film'], strengths: ['2mg/0.5mg', '8mg/2mg'], controlled: 'III' },

  // Stimulants — Schedule II
  { name: 'Methylphenidate', class: 'CNS stimulant', forms: ['tablet'], strengths: ['5mg', '10mg', '20mg'], controlled: 'II' },
  { name: 'Amphetamine-Dextroamphetamine', class: 'CNS stimulant', forms: ['tablet'], strengths: ['10mg', '20mg', '30mg'], controlled: 'II' },
  { name: 'Lisdexamfetamine', class: 'CNS stimulant', forms: ['capsule'], strengths: ['30mg', '50mg', '70mg'], controlled: 'II' },

  // Anticoagulants / antiplatelets
  { name: 'Warfarin', class: 'Vitamin K antagonist anticoagulant', forms: ['tablet'], strengths: ['1mg', '2mg', '5mg'] },
  { name: 'Apixaban', class: 'Factor Xa inhibitor anticoagulant', forms: ['tablet'], strengths: ['2.5mg', '5mg'] },
  { name: 'Rivaroxaban', class: 'Factor Xa inhibitor anticoagulant', forms: ['tablet'], strengths: ['10mg', '15mg', '20mg'] },
  { name: 'Clopidogrel', class: 'Antiplatelet', forms: ['tablet'], strengths: ['75mg'] },
  { name: 'Aspirin Low-Dose', class: 'Antiplatelet', forms: ['tablet'], strengths: ['81mg'] },

  // Asthma / COPD
  { name: 'Albuterol', class: 'Short-acting beta agonist', forms: ['inhaler'], strengths: ['90mcg/actuation'] },
  { name: 'Fluticasone', class: 'Inhaled corticosteroid', forms: ['inhaler'], strengths: ['44mcg', '110mcg', '220mcg'] },
  { name: 'Montelukast', class: 'Leukotriene receptor antagonist', forms: ['tablet'], strengths: ['4mg', '5mg', '10mg'] },
  { name: 'Budesonide-Formoterol', class: 'Combination inhaler', forms: ['inhaler'], strengths: ['80mcg/4.5mcg', '160mcg/4.5mcg'] },
  { name: 'Tiotropium', class: 'Long-acting anticholinergic', forms: ['inhaler'], strengths: ['18mcg'] },

  // Allergy / antihistamines
  { name: 'Cetirizine', class: 'Antihistamine', forms: ['tablet'], strengths: ['5mg', '10mg'] },
  { name: 'Loratadine', class: 'Antihistamine', forms: ['tablet'], strengths: ['10mg'] },
  { name: 'Fexofenadine', class: 'Antihistamine', forms: ['tablet'], strengths: ['60mg', '180mg'] },
  { name: 'Fluticasone Nasal Spray', class: 'Nasal corticosteroid', forms: ['nasal spray'], strengths: ['50mcg/actuation'] },

  // Analgesics / neuropathic pain
  { name: 'Ibuprofen', class: 'NSAID', forms: ['tablet'], strengths: ['200mg', '400mg', '600mg', '800mg'] },
  { name: 'Naproxen', class: 'NSAID', forms: ['tablet'], strengths: ['250mg', '375mg', '500mg'] },
  { name: 'Meloxicam', class: 'NSAID', forms: ['tablet'], strengths: ['7.5mg', '15mg'] },
  { name: 'Celecoxib', class: 'NSAID (COX-2 selective)', forms: ['capsule'], strengths: ['100mg', '200mg'] },
  { name: 'Gabapentin', class: 'Anticonvulsant / neuropathic pain', forms: ['capsule'], strengths: ['100mg', '300mg', '600mg'] },
  { name: 'Pregabalin', class: 'Anticonvulsant / neuropathic pain', forms: ['capsule'], strengths: ['25mg', '75mg', '150mg'] },
  { name: 'Cyclobenzaprine', class: 'Skeletal muscle relaxant', forms: ['tablet'], strengths: ['5mg', '10mg'] },
  { name: 'Baclofen', class: 'Skeletal muscle relaxant', forms: ['tablet'], strengths: ['10mg', '20mg'] },
  { name: 'Tizanidine', class: 'Skeletal muscle relaxant', forms: ['tablet'], strengths: ['2mg', '4mg'] },

  // Dermatology
  { name: 'Tretinoin', class: 'Retinoid', forms: ['cream'], strengths: ['0.025%', '0.05%'] },
  { name: 'Clindamycin Gel', class: 'Topical antibiotic', forms: ['gel'], strengths: ['1%'] },
  { name: 'Triamcinolone', class: 'Topical corticosteroid', forms: ['cream'], strengths: ['0.025%', '0.1%'] },
  { name: 'Hydrocortisone', class: 'Topical corticosteroid', forms: ['cream'], strengths: ['1%', '2.5%'] },
  { name: 'Ketoconazole', class: 'Topical antifungal', forms: ['cream'], strengths: ['2%'] },

  // Contraceptives / hormones
  { name: 'Norethindrone-Ethinyl Estradiol', class: 'Combined oral contraceptive', forms: ['tablet'], strengths: ['1mg/35mcg'] },
  { name: 'Medroxyprogesterone', class: 'Progestin', forms: ['injection'], strengths: ['150mg/mL'] },

  // Antivirals
  { name: 'Valacyclovir', class: 'Antiviral', forms: ['tablet'], strengths: ['500mg', '1000mg'] },
  { name: 'Oseltamivir', class: 'Antiviral', forms: ['capsule'], strengths: ['30mg', '45mg', '75mg'] },
  { name: 'Acyclovir', class: 'Antiviral', forms: ['tablet'], strengths: ['400mg', '800mg'] },

  // Biologics / specialty injectables
  { name: 'Adalimumab', class: 'TNF-alpha inhibitor biologic', forms: ['injection pen'], strengths: ['40mg/0.4mL'] },
  { name: 'Etanercept', class: 'TNF-alpha inhibitor biologic', forms: ['injection pen'], strengths: ['50mg/mL'] },

  // Urology
  { name: 'Tamsulosin', class: 'Alpha blocker (BPH)', forms: ['capsule'], strengths: ['0.4mg'] },
  { name: 'Finasteride', class: '5-alpha reductase inhibitor', forms: ['tablet'], strengths: ['1mg', '5mg'] },
  { name: 'Oxybutynin', class: 'Anticholinergic (overactive bladder)', forms: ['tablet'], strengths: ['5mg'] },
  { name: 'Solifenacin', class: 'Anticholinergic (overactive bladder)', forms: ['tablet'], strengths: ['5mg', '10mg'] },

  // Bone health
  { name: 'Alendronate', class: 'Bisphosphonate', forms: ['tablet'], strengths: ['35mg', '70mg'] },

  // Seizure / neurology
  { name: 'Levetiracetam', class: 'Anticonvulsant', forms: ['tablet'], strengths: ['250mg', '500mg', '750mg'] },
  { name: 'Lamotrigine', class: 'Anticonvulsant', forms: ['tablet'], strengths: ['25mg', '100mg', '200mg'] },
  { name: 'Topiramate', class: 'Anticonvulsant', forms: ['tablet'], strengths: ['25mg', '50mg', '100mg'] },
  { name: 'Phenytoin', class: 'Anticonvulsant', forms: ['capsule'], strengths: ['100mg'] },
  { name: 'Sumatriptan', class: 'Triptan (migraine)', forms: ['tablet'], strengths: ['25mg', '50mg', '100mg'] },
  { name: 'Rizatriptan', class: 'Triptan (migraine)', forms: ['tablet'], strengths: ['5mg', '10mg'] },

  // Ophthalmology
  { name: 'Latanoprost', class: 'Prostaglandin analog (glaucoma)', forms: ['ophthalmic solution'], strengths: ['0.005%'] },
  { name: 'Timolol Eye Drops', class: 'Beta blocker (glaucoma)', forms: ['ophthalmic solution'], strengths: ['0.25%', '0.5%'] },
];

function expandCatalog(base) {
  const catalog = [];
  let seq = 1;
  for (const drug of base) {
    for (const strength of drug.strengths) {
      for (const form of drug.forms) {
        catalog.push({
          id: `drug-${seq++}`,
          name: `${drug.name} ${strength}`,
          genericName: drug.name,
          drugClass: drug.class,
          form,
          strength,
          isControlledSubstance: !!drug.controlled,
          controlledSchedule: drug.controlled || null,
          typicalDaysSupply: drug.controlled ? 30 : 90,
        });
      }
    }
  }
  return catalog;
}

const DRUG_DATABASE = expandCatalog(BASE_DRUGS);

function searchDrugs(query, limit = 50) {
  const q = (query || '').trim().toLowerCase();
  const results = !q
    ? DRUG_DATABASE
    : DRUG_DATABASE.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.genericName.toLowerCase().includes(q) ||
          d.drugClass.toLowerCase().includes(q)
      );
  return results.slice(0, limit);
}

module.exports = { DRUG_DATABASE, searchDrugs };
