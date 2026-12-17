-- CLIENT only. Repair the country-length lookup omitted when 202611300005 was submitted remotely.
-- Keep this identical to the canonical 202611300005 validator, including Mongolia (MN).
begin;
create or replace function client_private.valid_external_iban(v text) returns boolean language plpgsql immutable set search_path='' as $$
declare lengths constant jsonb:='{"AL":28,"AD":24,"AT":20,"AZ":28,"BH":22,"BE":16,"BA":20,"BR":29,"BG":22,"CR":22,"HR":21,"CY":28,"CZ":24,"DK":18,"DO":28,"TL":23,"EE":20,"FO":18,"FI":18,"FR":27,"GE":22,"DE":22,"GI":23,"GR":27,"GL":18,"GT":28,"HU":28,"IS":26,"IQ":23,"IE":22,"IL":23,"IT":27,"JO":30,"KZ":20,"XK":20,"KW":30,"LV":21,"LB":28,"LI":21,"LT":20,"LU":20,"MT":31,"MR":27,"MU":30,"MD":24,"MC":27,"ME":22,"NL":18,"MK":19,"NO":15,"PK":24,"PS":29,"PL":28,"PT":25,"QA":29,"RO":24,"LC":32,"SM":27,"ST":25,"SA":24,"RS":22,"SC":31,"SK":24,"SI":19,"ES":24,"SE":24,"CH":21,"TN":24,"TR":26,"UA":29,"AE":23,"GB":22,"VA":22,"VG":24,"SV":28,"BI":27,"DJ":27,"EG":29,"RU":33,"SD":18,"SO":23,"NI":28,"MN":20,"FK":18,"OM":23,"HN":28,"YE":30}';c text;digits text;remainder int:=0;i int;begin
 if v is null or length(v) is distinct from (lengths->>substring(v,1,2))::int or v !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' or substring(v,3,2)='00' then return false;end if;
 for c in select regexp_split_to_table(substring(v,5)||substring(v,1,4),'') loop
  digits:=case when c~'^[A-Z]$' then (ascii(c)-55)::text else c end;
  for i in 1..length(digits) loop remainder:=(remainder*10+substring(digits,i,1)::int)%97;end loop;
 end loop;return remainder=1;
end $$;
commit;
