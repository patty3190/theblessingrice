-- 2026-12-21 追加：禮盒專區（新年禮盒）
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行。
-- 禮盒就是分類為「禮盒」的商品；首頁要不要顯示禮盒區塊由 settings.giftbox_on 控制。
-- 另外建立公開的圖片空間 product-images，讓後台可以直接上傳商品照片（只有管理員能上傳）。

alter table public.settings add column if not exists giftbox_on boolean not null default false;
alter table public.settings add column if not exists giftbox_title text not null default '新年禮盒';
alter table public.settings add column if not exists giftbox_desc text not null default '把雲林大埤的米香，裝進一份心意，送給重要的人。';

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "product images admin insert" on storage.objects;
create policy "product images admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product images admin update" on storage.objects;
create policy "product images admin update" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product images admin delete" on storage.objects;
create policy "product images admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

select giftbox_on, giftbox_title, giftbox_desc from public.settings;
