-- Phân quyền thẻ tín dụng. Chạy 1 lần trong Supabase > SQL Editor, TRƯỚC khi deploy code mới.
-- Chạy lại nhiều lần vẫn an toàn.
begin;

alter table public.profiles add column if not exists credit_card_enabled boolean not null default false;

-- Tài khoản hiện có: bật cho admin và người đã từng quẹt thẻ.
update public.profiles p set credit_card_enabled = true
where p.role = 'admin'
   or exists (select 1 from public.fin_transactions t where t.user_id = p.id and t.payment_method = 'credit');

create or replace function public.has_credit_card() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select credit_card_enabled from profiles where id = auth.uid()), false);
$$;

create or replace function public.list_credit_card_user_ids() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Chỉ admin được xem danh sách này';
  end if;
  return query select id from profiles where credit_card_enabled;
end $$;

create or replace function public.set_user_credit_card(target_user_id uuid, enabled boolean) returns void
language plpgsql security definer set search_path = public as $$
declare debt numeric;
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Chỉ admin được phân quyền';
  end if;
  if enabled is not true then
    select coalesce((select sum(amount) from fin_transactions
                     where user_id = target_user_id and payment_method = 'credit' and type = 'expense'), 0)
         + coalesce((select sum(case when type = 'adjustment' then amount else -amount end)
                     from fin_credit_card_ledger where user_id = target_user_id), 0)
      into debt;
    if debt > 0 then
      raise exception 'Người này còn dư nợ thẻ % đ, cần trả hết trước khi thu hồi quyền', round(debt);
    end if;
  end if;
  update profiles set credit_card_enabled = coalesce(enabled, false) where id = target_user_id;
end $$;

-- Chặn ở database: không có quyền thì không tạo/sửa được dữ liệu thẻ.
drop policy if exists "credit permission insert" on public.fin_transactions;
create policy "credit permission insert" on public.fin_transactions as restrictive for insert
  with check (payment_method is distinct from 'credit' or public.has_credit_card());
drop policy if exists "credit permission update" on public.fin_transactions;
create policy "credit permission update" on public.fin_transactions as restrictive for update
  using (true) with check (payment_method is distinct from 'credit' or public.has_credit_card());

drop policy if exists "credit permission insert" on public.fin_credit_card_ledger;
create policy "credit permission insert" on public.fin_credit_card_ledger as restrictive for insert
  with check (public.has_credit_card());
drop policy if exists "credit permission update" on public.fin_credit_card_ledger;
create policy "credit permission update" on public.fin_credit_card_ledger as restrictive for update
  using (public.has_credit_card());

drop policy if exists "credit permission insert" on public.fin_credit_card_settings;
create policy "credit permission insert" on public.fin_credit_card_settings as restrictive for insert
  with check (public.has_credit_card());
drop policy if exists "credit permission update" on public.fin_credit_card_settings;
create policy "credit permission update" on public.fin_credit_card_settings as restrictive for update
  using (public.has_credit_card());

commit;
