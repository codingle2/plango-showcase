import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Page } from '@/shared/api/contract'
import { useRemoteData } from './useRemoteData'

type Choices = Record<string, readonly string[]>
type ListQuery<Options extends Choices, Text extends string> = {
  [Name in keyof Options]: Options[Name][number]
} & { [Name in Text]: string } & { page: number }

interface ListOptions<Options extends Choices, Text extends string, Item> {
  /** 고를 수 있는 조건. 첫 번째가 기본값이다 */
  choices: Options
  /** 직접 적는 조건 (검색어 등) */
  texts: readonly Text[]
  fetch: (query: ListQuery<Options, Text>) => Promise<Page<Item>>
}

/**
 * 검색어, 조건, 쪽 번호를 주소에 담아 두는 목록.
 * 새로고침하거나 상세 화면에서 뒤로 와도 보던 목록이 그대로 나온다.
 */
export function useListPage<const Options extends Choices, const Text extends string, Item>({
  choices,
  texts,
  fetch,
}: ListOptions<Options, Text, Item>) {
  const route = useRoute()
  const router = useRouter()
  /** 한 화면을 탭으로 나눈 곳은 탭마다 다른 목록이다 */
  const readPlace = () => `${route.path}#${String(route.query.tab ?? '')}`
  const ownPlace = readPlace()

  const readText = (name: string) => {
    const value = route.query[name]
    return typeof value === 'string' ? value : ''
  }
  const query = computed(() => {
    const chosen = Object.entries(choices).map(([name, options]) => {
      const value = readText(name)
      return [name, options.includes(value) ? value : options[0]]
    })
    const page = Math.max(1, Math.trunc(Number(readText('page'))) || 1)
    const typed = texts.map((name) => [name, readText(name)])
    return { ...Object.fromEntries([...chosen, ...typed]), page } as ListQuery<Options, Text>
  })

  const { data, errorMessage, isLoading, reload } = useRemoteData(() => fetch(query.value))
  watch(
    () => JSON.stringify(query.value),
    () => {
      // 다른 화면이나 탭으로 옮겨 가는 중에는 다시 부르지 않는다
      if (readPlace() === ownPlace) {
        void reload()
      }
    },
  )

  /** 조건을 바꾸면 첫 쪽부터 다시 본다. 기본값은 주소에 남기지 않는다 */
  function setFilter(name: (keyof Options & string) | Text, value: string): void {
    const isDefault = value === '' || value === choices[name]?.[0]
    void router.push({ query: { ...route.query, [name]: isDefault ? undefined : value, page: undefined } })
  }
  function goToPage(page: number): void {
    void router.push({ query: { ...route.query, page: page === 1 ? undefined : String(page) } })
  }

  return { query, data, errorMessage, isLoading, reload, setFilter, goToPage }
}
