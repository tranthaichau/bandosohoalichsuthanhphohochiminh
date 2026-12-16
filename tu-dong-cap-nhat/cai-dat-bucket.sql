-- Chạy trong Supabase > SQL Editor (một lần duy nhất)
insert into storage.buckets (id, name, public) values ('map-data', 'map-data', true)
on conflict (id) do nothing;

-- Ai cũng đọc được file (bản đồ công khai)
create policy "map-data doc cong khai" on storage.objects
  for select using (bucket_id = 'map-data');

-- Chỉ quản trị viên được ghi/cập nhật
create policy "map-data quan tri ghi" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'map-data' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

create policy "map-data quan tri sua" on storage.objects
  for update to authenticated
  using (bucket_id = 'map-data' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
