import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'

export default function CarMaintenanceServiceMVP() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [car, setCar] = useState(null)
  const [items, setItems] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)

  const [authForm, setAuthForm] = useState({
    email: '',
    password: '',
  })

  const [carForm, setCarForm] = useState({
    nickname: '',
    model: '',
    year: '',
    mileage: '',
  })

  const [itemForm, setItemForm] = useState({
    category: '',
    name: '',
    cycle_days: '',
    cycle_km: '',
    last_changed: '',
    last_mileage: '',
    expected_cost: '',
    vendor: '',
    note: '',
  })

  const [historyForm, setHistoryForm] = useState({
    item_id: '',
    change_date: '',
    mileage: '',
    cost: '',
    shop: '',
    memo: '',
  })

  const statusConfig = {
    overdue: {
      label: '긴급',
      badge: 'bg-red-100 text-red-700 border-red-200',
      dot: 'bg-red-500',
      card: 'border-red-200',
      cta: '지금 교체하기',
    },
    soon: {
      label: '예정',
      badge: 'bg-amber-100 text-amber-700 border-amber-200',
      dot: 'bg-amber-500',
      card: 'border-amber-200',
      cta: '예약하기',
    },
    ok: {
      label: '정상',
      badge: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      dot: 'bg-emerald-500',
      card: 'border-slate-200',
      cta: '기록 보기',
    },
  }

  const currency = (value) => `${Number(value || 0).toLocaleString()}원`

  const getItemView = (item) => {
    const today = new Date()
    const lastChanged = item.last_changed ? new Date(item.last_changed) : null

    let diffDays = 0
    if (lastChanged) {
      diffDays = Math.floor((today - lastChanged) / (1000 * 60 * 60 * 24))
    }

    let status = 'ok'
    let dueText = '정상'
    let daysText = '정상'

    if (item.cycle_days && diffDays >= item.cycle_days) {
      status = 'overdue'
      dueText = '교체 필요'
      daysText = `${diffDays - item.cycle_days}일 지남`
    } else if (item.cycle_days && item.cycle_days - diffDays <= 30) {
      status = 'soon'
      dueText = '곧 교체 예정'
      daysText = `${item.cycle_days - diffDays}일 남음`
    }

    const cycleDaysText = item.cycle_days ? `${item.cycle_days}일` : '-'
    const cycleKmText = item.cycle_km ? `${item.cycle_km.toLocaleString()}km` : '-'

    return {
      ...item,
      status,
      dueText,
      daysText,
      cycle: `${cycleDaysText} / ${cycleKmText}`,
      expectedCost: item.expected_cost || 0,
      lastChanged: item.last_changed || '-',
    }
  }

const refreshAll = async (currentSession = session) => {
  try {
    setLoading(true)

    if (!currentSession?.user?.id) {
      setCar(null)
      setItems([])
      setHistory([])
      return
    }

    const userId = currentSession.user.id

    const { data: currentCar, error: carError } = await supabase
      .from('cars')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (carError) {
      console.error('차량 조회 실패:', carError)
      setCar(null)
      setItems([])
      setHistory([])
      return
    }

    setCar(currentCar)

    if (!currentCar?.id) {
      setItems([])
      setHistory([])
      return
    }

    const { data: currentItems, error: itemsError } = await supabase
      .from('maintenance_items')
      .select('*')
      .eq('car_id', currentCar.id)
      .order('created_at', { ascending: false })

    if (itemsError) {
      console.error('소모품 조회 실패:', itemsError)
      setItems([])
      setHistory([])
      return
    }

    setItems(currentItems || [])

    const itemIds = (currentItems || []).map((item) => item.id)

    if (itemIds.length === 0) {
      setHistory([])
      return
    }

    const { data: currentHistory, error: historyError } = await supabase
      .from('maintenance_history')
      .select(`
        id,
        item_id,
        change_date,
        mileage,
        cost,
        shop,
        memo,
        created_at,
        maintenance_items (
          id,
          category,
          name
        )
      `)
      .in('item_id', itemIds)
      .order('change_date', { ascending: false })

    if (historyError) {
      console.error('정비 이력 조회 실패:', historyError)
      setHistory([])
      return
    }

    setHistory(currentHistory || [])
  } catch (err) {
    console.error('refreshAll 예외:', err)
    setCar(null)
    setItems([])
    setHistory([])
  } finally {
    setLoading(false)
  }
}  

useEffect(() => {
  const initAuth = async () => {
    const {
      data: { session: currentSession },
    } = await supabase.auth.getSession()

    setSession(currentSession)
    setAuthLoading(false)
  }

  initAuth()

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, currentSession) => {
    setSession(currentSession)
    setAuthLoading(false)
  })

  return () => subscription.unsubscribe()
}, [])

useEffect(() => {
  if (authLoading) return
  refreshAll(session)
}, [authLoading, session])

useEffect(() => {
  if (authLoading) return
  refreshAll(session)
}, [authLoading, session])

  const viewedItems = useMemo(() => items.map(getItemView), [items])

  const summary = useMemo(() => {
    const overdue = viewedItems.filter((item) => item.status === 'overdue').length
    const upcoming = viewedItems.filter((item) => item.status === 'soon').length
    const annualCost = viewedItems.reduce((sum, item) => sum + Number(item.expectedCost || 0), 0)
    const totalRecords = viewedItems.length

    return {
      overdue,
      upcoming,
      annualCost,
      totalRecords,
    }
  }, [viewedItems])

  const viewedHistory = useMemo(() => {
    return history.map((record) => ({
      ...record,
      itemLabel:
        record.maintenance_items?.name ||
        record.maintenance_items?.category ||
        '정비 항목',
    }))
  }, [history])

  const handleAuthFormChange = (e) => {
    const { name, value } = e.target
    setAuthForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleCarFormChange = (e) => {
    const { name, value } = e.target
    setCarForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleItemFormChange = (e) => {
    const { name, value } = e.target
    setItemForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleHistoryFormChange = (e) => {
    const { name, value } = e.target
    setHistoryForm((prev) => ({ ...prev, [name]: value }))
  }

  const signUp = async (e) => {
    e.preventDefault()

    const { error } = await supabase.auth.signUp({
      email: authForm.email,
      password: authForm.password,
    })

    if (error) {
      console.error('회원가입 실패:', error)
      alert(error.message)
      return
    }

    alert('회원가입 완료. 이메일 인증이 켜져 있으면 메일을 확인해주세요.')
  }

  const signIn = async (e) => {
    e.preventDefault()

    const { error } = await supabase.auth.signInWithPassword({
      email: authForm.email,
      password: authForm.password,
    })

    if (error) {
      console.error('로그인 실패:', error)
      alert(error.message)
      return
    }

    setAuthForm({ email: '', password: '' })
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()

    if (error) {
      console.error('로그아웃 실패:', error)
      alert(error.message)
    }
  }

  const addCar = async (e) => {
    e.preventDefault()

    if (!session?.user?.id) {
      alert('먼저 로그인하세요.')
      return
    }

    const payload = {
      nickname: carForm.nickname,
      model: carForm.model,
      year: carForm.year ? Number(carForm.year) : null,
      mileage: carForm.mileage ? Number(carForm.mileage) : null,
      user_id: session.user.id,
    }

    const { error } = await supabase.from('cars').insert([payload])

    if (error) {
      console.error('차량 추가 실패:', error)
      alert('차량 추가 실패')
      return
    }

    setCarForm({
      nickname: '',
      model: '',
      year: '',
      mileage: '',
    })

    await refreshAll()
    alert('차량 추가 완료')
  }

  const addItem = async (e) => {
    e.preventDefault()

    if (!session?.user?.id) {
      alert('먼저 로그인하세요.')
      return
    }

    if (!car?.id) {
      alert('먼저 차량을 추가하거나 선택된 차량이 있어야 합니다.')
      return
    }

    const payload = {
      car_id: car.id,
      category: itemForm.category,
      name: itemForm.name,
      cycle_days: itemForm.cycle_days ? Number(itemForm.cycle_days) : null,
      cycle_km: itemForm.cycle_km ? Number(itemForm.cycle_km) : null,
      last_changed: itemForm.last_changed || null,
      last_mileage: itemForm.last_mileage ? Number(itemForm.last_mileage) : null,
      expected_cost: itemForm.expected_cost ? Number(itemForm.expected_cost) : null,
      vendor: itemForm.vendor,
      note: itemForm.note,
    }

    const { error } = await supabase.from('maintenance_items').insert([payload])

    if (error) {
      console.error('소모품 추가 실패:', error)
      alert('소모품 추가 실패')
      return
    }

    setItemForm({
      category: '',
      name: '',
      cycle_days: '',
      cycle_km: '',
      last_changed: '',
      last_mileage: '',
      expected_cost: '',
      vendor: '',
      note: '',
    })

    await refreshAll()
    alert('소모품 추가 완료')
  }

  const addHistory = async (e) => {
    e.preventDefault()

    if (!session?.user?.id) {
      alert('먼저 로그인하세요.')
      return
    }

    if (!historyForm.item_id) {
      alert('소모품을 선택해주세요.')
      return
    }

    const payload = {
      item_id: historyForm.item_id,
      change_date: historyForm.change_date || null,
      mileage: historyForm.mileage ? Number(historyForm.mileage) : null,
      cost: historyForm.cost ? Number(historyForm.cost) : null,
      shop: historyForm.shop,
      memo: historyForm.memo,
    }

    const { error } = await supabase.from('maintenance_history').insert([payload])

    if (error) {
      console.error('정비 이력 추가 실패:', error)
      alert('정비 이력 추가 실패')
      return
    }

    setHistoryForm({
      item_id: '',
      change_date: '',
      mileage: '',
      cost: '',
      shop: '',
      memo: '',
    })

    await refreshAll()
    alert('정비 이력 추가 완료')
  }

  if (authLoading) {
    return <div className="p-10">인증 확인 중...</div>
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
        <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="text-sm font-semibold text-sky-600">CarCare Pro</div>
          <h1 className="mt-2 text-2xl font-bold">로그인 / 회원가입</h1>
          <p className="mt-2 text-sm text-slate-500">사용자별 차량 데이터를 분리하려면 먼저 로그인해야 합니다.</p>

          <form className="mt-6 space-y-3">
            <Input name="email" type="email" placeholder="이메일" value={authForm.email} onChange={handleAuthFormChange} />
            <Input name="password" type="password" placeholder="비밀번호" value={authForm.password} onChange={handleAuthFormChange} />
            <button
              type="button"
              onClick={signIn}
              className="w-full rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              로그인
            </button>
            <button
              type="button"
              onClick={signUp}
              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700"
            >
              회원가입
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div>
            <div className="text-sm font-semibold text-sky-600">CarCare Pro</div>
            <h1 className="text-2xl font-bold tracking-tight">차량 소모품 · 유지비 관리 서비스</h1>
            <p className="mt-1 text-sm text-slate-500">{session.user.email}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => refreshAll()}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium shadow-sm transition hover:-translate-y-0.5 hover:shadow"
            >
              새로고침
            </button>
            <button
              onClick={signOut}
              className="rounded-2xl bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow"
            >
              로그아웃
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-3xl bg-gradient-to-br from-slate-900 to-slate-700 p-8 text-white shadow-sm">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-slate-300">현재 관리 중인 차량</p>

                {loading && (
                  <>
                    <h2 className="mt-2 text-3xl font-bold">불러오는 중...</h2>
                    <p className="mt-2 text-slate-200">차량 정보를 불러오고 있습니다.</p>
                  </>
                )}

                {!loading && !car && (
                  <>
                    <h2 className="mt-2 text-3xl font-bold">등록된 차량 없음</h2>
                    <p className="mt-2 text-slate-200">아래 폼에서 차량을 먼저 추가해 주세요.</p>
                  </>
                )}

                {!loading && car && (
                  <>
                    <h2 className="mt-2 text-3xl font-bold">{car.nickname}</h2>
                    <p className="mt-2 text-slate-200">
                      {car.year} · {car.model} · {car.mileage?.toLocaleString()}km
                    </p>
                  </>
                )}
              </div>

              <div className="rounded-2xl bg-white/10 px-4 py-3 text-right">
                <div className="text-xs text-slate-300">다음 점검 추천</div>
                <div className="mt-1 text-xl font-bold">D-14</div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <SummaryCard title="긴급 교체" value={`${summary.overdue}건`} sub="즉시 확인 필요" />
              <SummaryCard title="예정 항목" value={`${summary.upcoming}건`} sub="다가오는 교체" />
              <SummaryCard title="연간 유지비" value={currency(summary.annualCost)} sub="현재 등록 항목 기준" />
              <SummaryCard title="누적 기록" value={`${summary.totalRecords}건`} sub="소모품 등록 개수" />
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">이번 주 해야 할 일</p>
                <h3 className="text-xl font-bold">우선순위 알림</h3>
              </div>
              <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-600">
                {summary.overdue}건 긴급
              </span>
            </div>

            <div className="space-y-4">
              {viewedItems.filter((item) => item.status !== 'ok').length === 0 && (
                <div className="rounded-2xl border border-slate-200 p-4 text-sm text-slate-500">
                  긴급 또는 예정된 소모품이 없습니다.
                </div>
              )}

              {viewedItems
                .filter((item) => item.status !== 'ok')
                .map((item) => {
                  const status = statusConfig[item.status]
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border ${status.card} p-4 transition hover:-translate-y-0.5 hover:shadow-sm`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className={`mt-1 h-2.5 w-2.5 rounded-full ${status.dot}`} />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-slate-500">{item.category}</span>
                              <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${status.badge}`}>
                                {status.label}
                              </span>
                            </div>
                            <div className="mt-1 font-semibold">{item.name}</div>
                            <p className="mt-1 text-sm text-slate-600">
                              {item.dueText} · {item.daysText}
                            </p>
                          </div>
                        </div>
                        <button className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:opacity-90">
                          {status.cta}
                        </button>
                      </div>
                    </div>
                  )
                })}
            </div>
          </div>
        </section>

        <section className="mt-8 grid gap-8 lg:grid-cols-3">
          <FormCard title="차량 추가">
            <form onSubmit={addCar} className="space-y-3">
              <Input name="nickname" placeholder="차량 별칭" value={carForm.nickname} onChange={handleCarFormChange} />
              <Input name="model" placeholder="모델명" value={carForm.model} onChange={handleCarFormChange} />
              <Input name="year" placeholder="연식" value={carForm.year} onChange={handleCarFormChange} />
              <Input name="mileage" placeholder="주행거리" value={carForm.mileage} onChange={handleCarFormChange} />
              <SubmitButton text="차량 저장" />
            </form>
          </FormCard>

          <FormCard title="소모품 추가">
            <form onSubmit={addItem} className="space-y-3">
              <Input name="category" placeholder="카테고리 (예: 엔진오일)" value={itemForm.category} onChange={handleItemFormChange} />
              <Input name="name" placeholder="상품/항목명" value={itemForm.name} onChange={handleItemFormChange} />
              <Input name="cycle_days" placeholder="교체주기(일)" value={itemForm.cycle_days} onChange={handleItemFormChange} />
              <Input name="cycle_km" placeholder="교체주기(km)" value={itemForm.cycle_km} onChange={handleItemFormChange} />
              <Input name="last_changed" type="date" value={itemForm.last_changed} onChange={handleItemFormChange} />
              <Input name="last_mileage" placeholder="마지막 교체 주행거리" value={itemForm.last_mileage} onChange={handleItemFormChange} />
              <Input name="expected_cost" placeholder="예상 비용" value={itemForm.expected_cost} onChange={handleItemFormChange} />
              <Input name="vendor" placeholder="정비소/구매처" value={itemForm.vendor} onChange={handleItemFormChange} />
              <Textarea name="note" placeholder="메모" value={itemForm.note} onChange={handleItemFormChange} />
              <SubmitButton text="소모품 저장" />
            </form>
          </FormCard>

          <FormCard title="정비 이력 추가">
            <form onSubmit={addHistory} className="space-y-3">
              <select
                name="item_id"
                value={historyForm.item_id}
                onChange={handleHistoryFormChange}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400"
              >
                <option value="">소모품 선택</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.category} - {item.name}
                  </option>
                ))}
              </select>
              <Input name="change_date" type="date" value={historyForm.change_date} onChange={handleHistoryFormChange} />
              <Input name="mileage" placeholder="교체 당시 주행거리" value={historyForm.mileage} onChange={handleHistoryFormChange} />
              <Input name="cost" placeholder="비용" value={historyForm.cost} onChange={handleHistoryFormChange} />
              <Input name="shop" placeholder="정비소" value={historyForm.shop} onChange={handleHistoryFormChange} />
              <Textarea name="memo" placeholder="메모" value={historyForm.memo} onChange={handleHistoryFormChange} />
              <SubmitButton text="정비 이력 저장" />
            </form>
          </FormCard>
        </section>

        <section className="mt-8 grid gap-8 xl:grid-cols-[1.35fr_0.65fr]">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">소모품 관리</p>
                <h3 className="text-2xl font-bold">교체 주기 현황</h3>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {viewedItems.length === 0 && (
                <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm text-sm text-slate-500">
                  등록된 소모품이 없습니다.
                </div>
              )}

              {viewedItems.map((item) => {
                const status = statusConfig[item.status]

                return (
                  <article
                    key={item.id}
                    className={`rounded-3xl border ${status.card} bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-slate-500">{item.category}</div>
                        <h4 className="mt-1 text-lg font-bold leading-snug">{item.name}</h4>
                      </div>
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${status.badge}`}>
                        {status.label}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <InfoBox label="상태" value={item.dueText} />
                      <InfoBox label="기준" value={item.daysText} />
                      <InfoBox label="교체 주기" value={item.cycle} />
                      <InfoBox label="예상 비용" value={currency(item.expectedCost)} />
                      <InfoBox label="마지막 교체일" value={item.lastChanged} />
                      <InfoBox label="정비소" value={item.vendor || '-'} />
                    </div>

                    <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
                      <span className="font-semibold text-slate-800">메모:</span> {item.note || '-'}
                    </div>
                  </article>
                )
              })}
            </div>
          </div>

          <aside className="space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-sm font-medium text-slate-500">최근 정비 이력</p>
              <h3 className="mt-1 text-xl font-bold">교체 기록</h3>
              <div className="mt-4 space-y-3">
                {viewedHistory.length === 0 && (
                  <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-500">
                    등록된 정비 이력이 없습니다.
                  </div>
                )}

                {viewedHistory.map((record) => (
                  <div key={record.id} className="rounded-2xl bg-slate-50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold">{record.itemLabel}</div>
                        <div className="mt-1 text-sm text-slate-500">
                          {record.change_date} · {record.shop || '-'}
                        </div>
                        {record.memo && (
                          <div className="mt-1 text-xs text-slate-400">{record.memo}</div>
                        )}
                      </div>
                      <div className="text-sm font-semibold">{currency(record.cost)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </section>
      </main>
    </div>
  )
}

function SummaryCard({ title, value, sub }) {
  return (
    <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
      <div className="text-sm text-slate-300">{title}</div>
      <div className="mt-2 text-2xl font-bold">{value}</div>
      <div className="mt-1 text-xs text-slate-300">{sub}</div>
    </div>
  )
}

function InfoBox({ label, value }) {
  return (
    <div className="rounded-2xl bg-slate-50 p-3">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-semibold text-slate-900">{value}</div>
    </div>
  )
}

function FormCard({ title, children }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="mb-4 text-lg font-bold">{title}</h3>
      {children}
    </div>
  )
}

function Input({ name, value, onChange, placeholder, type = 'text' }) {
  return (
    <input
      name={name}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      type={type}
      className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400"
    />
  )
}

function Textarea({ name, value, onChange, placeholder }) {
  return (
    <textarea
      name={name}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rows={3}
      className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-400"
    />
  )
}

function SubmitButton({ text }) {
  return (
    <button
      type="submit"
      className="w-full rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90"
    >
      {text}
    </button>
  )
}
