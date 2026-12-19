import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, Modal, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, useScrollToTop } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SearchField } from '@/components/ui/SearchField';
import { BorderRadius, Colors, Spacing, Typography } from '../../../constants/theme';
import { aiToolRepository } from '../../../services/v2/toolkit/aiToolRepository';
import { AnimatedSegmentedTabs, FadeInSlide, ScalePressable } from '../../../components/motion/MotionPrimitives';
import { ToolCardSkeleton } from '../../../components/ui/Skeleton';
import { AiToolCard } from '../components/AiToolCard';
import { useToolkitDirectory } from '../hooks/useToolkitDirectory';
import type { AiTool, StudentDiscount, ToolkitSort, ToolkitTab } from '../models';
import { appAlert } from '@/utils/appAlert';

const toolkitStudioArt = require('../../../../assets/visuals/toolkit-studio.jpg');
const ToolkitSeparator = () => <View style={styles.separator} />;

export default function ToolkitScreen() {
  const params=useLocalSearchParams<{tab?:string}>();
  const [query,setQuery]=useState(''),[search,setSearch]=useState(''),[sort,setSort]=useState<ToolkitSort>('helpful'),[tab,setTab]=useState<ToolkitTab>(params.tab==='discounts'?'discounts':'tools'),[sortOpen,setSortOpen]=useState(false);
  const [discounts,setDiscounts]=useState<StudentDiscount[]>([]),[discountLoading,setDiscountLoading]=useState(false),[discountLoaded,setDiscountLoaded]=useState(false),[discountError,setDiscountError]=useState('');
  const directory=useToolkitDirectory(search,sort);
  const listRef=useRef<FlatList<any>>(null);
  useScrollToTop(listRef); // tapping the Toolkit tab while on Toolkit scrolls back to the top
  useEffect(()=>{const timer=setTimeout(()=>setSearch(query.trim()),300);return()=>clearTimeout(timer);},[query]);
  const loadDiscounts=useCallback(()=>{setDiscountLoading(true);setDiscountError('');void aiToolRepository.studentDiscounts().then((items)=>{setDiscounts(items);setDiscountLoaded(true);}).catch((cause)=>{setDiscountError(cause instanceof Error?cause.message:'Student discounts could not be loaded.');setDiscountLoaded(true);}).finally(()=>setDiscountLoading(false));},[]);
  useEffect(()=>{if(tab!=='discounts')return;let active=true;void Promise.resolve().then(()=>aiToolRepository.studentDiscounts()).then((items)=>{if(active){setDiscounts(items);setDiscountLoaded(true);}}).catch((cause)=>{if(active){setDiscountError(cause instanceof Error?cause.message:'Student discounts could not be loaded.');setDiscountLoaded(true);}}).finally(()=>{if(active)setDiscountLoading(false);});return()=>{active=false;};},[tab]);
  const discountsBusy=discountLoading||(tab==='discounts'&&!discountLoaded);
  const visibleDiscounts=useMemo(()=>discounts.filter((offer)=>!search||`${offer.toolName} ${offer.title} ${offer.description||''}`.toLowerCase().includes(search.toLowerCase())),[discounts,search]);
  const keyExtractor = useCallback((item: { id: string }) => item.id, []);
  const { toggleBookmark: toggleToolBookmark, bookmarkPendingIds } = directory;
  const renderToolItem = useCallback(
    ({ item, index }: { item: AiTool; index: number }) => withEntrance(index, <AiToolCard
        tool={item}
        bookmarkPending={bookmarkPendingIds.has(item.id)}
        onBookmark={(id) => void toggleToolBookmark(id)}
      />),
    [bookmarkPendingIds, toggleToolBookmark],
  );
  const renderDiscountItem = useCallback(
    ({ item, index }: { item: StudentDiscount; index: number }) => withEntrance(index, <DiscountCard discount={item} />),
    [],
  );
  const pageHeader=<View style={styles.header}>
    <View style={styles.showcaseBanner}>
      <Image source={toolkitStudioArt} resizeMode="cover" style={styles.showcaseImage} accessible={false} pointerEvents="none"/>
      <View style={[styles.showcaseScrim, Platform.OS==='web'&&styles.showcaseScrimWeb]} pointerEvents="none"/>
      <View style={styles.titleRow}>
        <View style={styles.titleCopy}>
          <Text style={styles.showcaseEyebrow}>AI STUDIO · PERKS</Text>
          <Text style={styles.pageTitle}>Toolkit</Text>
        </View>
        <View style={styles.headerActions}>
          <ScalePressable accessibilityRole="button" accessibilityLabel="Saved tools" onPress={()=>router.push('/toolkit/saved' as never)} style={styles.icon}><Ionicons name="bookmark-outline" size={19} color={Colors.white}/></ScalePressable>
          <ScalePressable accessibilityRole="button" accessibilityLabel="Suggest an AI tool" onPress={()=>router.push('/toolkit/submit' as never)} style={styles.add}><Ionicons name="add" size={20} color={Colors.textOnPrimary}/></ScalePressable>
        </View>
      </View>
    </View>
    <SearchField accessibilityLabel="Search AI tools" placeholder="Search AI tools" value={query} onChangeText={setQuery}/>
    <AnimatedSegmentedTabs<ToolkitTab>
      accessibilityLabel="Toolkit sections"
      options={[
        { key: 'tools', label: 'AI Tools' },
        { key: 'discounts', label: 'Student Discounts' },
      ]}
      value={tab}
      onChange={setTab}
    />
    {tab==='tools'?<View style={styles.listHeader}><Text style={styles.resultCount}>{directory.loading?'Loading tools…':`${directory.total} ${directory.total===1?'tool':'tools'}`}</Text><ScalePressable accessibilityRole="button" accessibilityLabel="Choose tool sort order" onPress={()=>setSortOpen(true)} style={styles.sort}><Ionicons name="swap-vertical" size={15} color={Colors.textSecondary}/><Text style={styles.sortText}>{sort==='helpful'?'Most helpful':'A–Z'}</Text></ScalePressable><Modal transparent visible={sortOpen} animationType="fade" onRequestClose={()=>setSortOpen(false)}><View style={styles.sortScrim}><Pressable accessibilityLabel="Close sort options" style={StyleSheet.absoluteFill} onPress={()=>setSortOpen(false)}/><View style={styles.sortMenu}><Text style={styles.sortTitle}>Sort AI tools</Text><ScalePressable accessibilityRole="radio" accessibilityState={{checked:sort==='helpful'}} onPress={()=>{setSort('helpful');setSortOpen(false);}} style={styles.sortOption}><Text style={styles.sortText}>Most helpful</Text>{sort==='helpful'?<Ionicons name="checkmark" size={16} color={Colors.primary}/>:null}</ScalePressable><ScalePressable accessibilityRole="radio" accessibilityState={{checked:sort==='name'}} onPress={()=>{setSort('name');setSortOpen(false);}} style={styles.sortOption}><Text style={styles.sortText}>Alphabetical A–Z</Text>{sort==='name'?<Ionicons name="checkmark" size={16} color={Colors.primary}/>:null}</ScalePressable></View></View></Modal></View>:<View style={styles.listHeader}><Text style={styles.resultCount}>{discountsBusy?'Loading discounts…':`${visibleDiscounts.length} ${visibleDiscounts.length===1?'discount':'discounts'}`}</Text></View>}
    {tab==='tools'&&directory.error?<ScalePressable onPress={directory.retry}><Text style={styles.error}>{directory.error} · Tap to retry</Text></ScalePressable>:null}
  </View>;
  if(tab==='tools')return <SafeAreaView style={styles.safe} edges={['top']}><FlatList<AiTool> ref={listRef} data={directory.tools} keyExtractor={keyExtractor} renderItem={renderToolItem} ItemSeparatorComponent={ToolkitSeparator} ListHeaderComponent={pageHeader} ListEmptyComponent={directory.loading?<LoadingSkeleton/>:<EmptyState message={directory.error?'Could not load tools. Tap Retry above.':search?'No tools match your search.':'No AI tools are available.'}/>} ListFooterComponent={directory.loadingMore?<ActivityIndicator style={{padding:16}} color={Colors.primary}/>:directory.hasMore?<ScalePressable onPress={directory.loadMore} style={styles.loadMore}><Text style={styles.loadMoreText}>Load more</Text></ScalePressable>:undefined} refreshControl={<RefreshControl refreshing={directory.refreshing} onRefresh={directory.refresh} tintColor={Colors.primary}/>} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} initialNumToRender={6} maxToRenderPerBatch={6} updateCellsBatchingPeriod={40} windowSize={5} removeClippedSubviews={Platform.OS !== 'web'}/></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={['top']}><FlatList<StudentDiscount> ref={listRef} data={visibleDiscounts} keyExtractor={keyExtractor} renderItem={renderDiscountItem} ItemSeparatorComponent={ToolkitSeparator} ListHeaderComponent={pageHeader} ListEmptyComponent={discountsBusy?<LoadingSkeleton/>:<EmptyState message={discountError||'No active student discounts right now.'}/>} refreshControl={<RefreshControl refreshing={discountLoading} onRefresh={loadDiscounts} tintColor={Colors.primary}/>} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} initialNumToRender={6} maxToRenderPerBatch={6} updateCellsBatchingPeriod={40} windowSize={5} removeClippedSubviews={Platform.OS !== 'web'}/></SafeAreaView>;
}

// Only the first screenful animates in, so long lists stay cheap.
function withEntrance(index:number,card:React.ReactElement){return index<6?<FadeInSlide delay={index*45} distance={10}>{card}</FadeInSlide>:card;}
function DiscountCard({discount}:{discount:StudentDiscount}){const [logoFailed,setLogoFailed]=useState(false);const open=async(rawUrl:string|null,kind:'website'|'offer')=>{if(!rawUrl)return;try{const normalized=/^[a-z][a-z\d+.-]*:\/\//i.test(rawUrl)?rawUrl:`https://${rawUrl}`;const url=new URL(normalized);if(url.protocol!=='https:')throw new Error();await Linking.openURL(url.toString());}catch{appAlert(kind==='offer'?'Offer link unavailable':'Website unavailable',kind==='offer'?'This offer does not have a valid HTTPS destination.':'The provider website does not have a valid HTTPS destination.');}};const websiteLabel=(()=>{try{return new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(discount.providerWebsiteUrl)?discount.providerWebsiteUrl:`https://${discount.providerWebsiteUrl}`).hostname.replace(/^www\./,'');}catch{return discount.providerWebsiteUrl;}})();const initials=discount.toolName.trim().charAt(0).toUpperCase()||'?';return <View style={styles.discount}><View style={providerStyles.row}>{discount.providerLogoUrl&&!logoFailed?<Image source={{uri:discount.providerLogoUrl}} accessibilityLabel={`${discount.toolName} logo`} accessible style={providerStyles.logo} resizeMode="contain" onError={()=>setLogoFailed(true)}/>:<View accessibilityLabel={`${discount.toolName} logo`} accessible style={providerStyles.fallback}><Text style={providerStyles.initial}>{initials}</Text></View>}<ScalePressable accessibilityRole="link" accessibilityLabel={`Visit ${discount.toolName} official website`} onPress={()=>void open(discount.providerWebsiteUrl,'website')} style={providerStyles.link}><Text numberOfLines={1} ellipsizeMode="middle" style={providerStyles.website}>{websiteLabel}</Text><Ionicons name="open-outline" size={13} color={Colors.textMuted}/></ScalePressable></View><Text style={styles.discountTitle}>{discount.title}</Text>{discount.description?.trim()?<Text style={styles.discountBody}>{discount.description.trim()}</Text>:null}{discount.eligibility?.trim()?<Text style={styles.discountBody}>{discount.eligibility.trim()}</Text>:null}{discount.expiresAt?<Text style={styles.discountExpiry}>Expires {new Date(discount.expiresAt).toLocaleDateString()}</Text>:null}{discount.redemptionUrl?<ScalePressable accessibilityRole="link" onPress={()=>void open(discount.redemptionUrl,'offer')} style={styles.offerLink}><Ionicons name="open-outline" size={14} color={Colors.textPrimary}/><Text style={styles.offerLinkText}>View offer</Text></ScalePressable>:null}</View>}
function LoadingSkeleton(){return <ToolCardSkeleton count={4} />}
function EmptyState({message}:{message:string}){return <View style={styles.empty}><Ionicons name="sparkles-outline" size={22} color={Colors.textMuted}/><Text style={styles.emptyText}>{message}</Text></View>}

const providerStyles=StyleSheet.create({row:{minHeight:30,flexDirection:'row',alignItems:'center',gap:8},logo:{width:28,height:28,borderRadius:8,backgroundColor:Colors.surface,borderWidth:1,borderColor:Colors.border},fallback:{width:28,height:28,borderRadius:8,backgroundColor:Colors.surfaceHighlight,borderWidth:1,borderColor:Colors.border,alignItems:'center',justifyContent:'center'},initial:{color:Colors.primary,fontSize:12,fontWeight:Typography.bold},link:{flex:1,minWidth:0,minHeight:30,flexDirection:'row',alignItems:'center',gap:5},website:{flexShrink:1,color:Colors.textSecondary,fontSize:11,fontWeight:Typography.medium}});

const styles=StyleSheet.create({safe:{flex:1,backgroundColor:Colors.background},separator:{height:10},list:{width:'100%',maxWidth:760,alignSelf:'center',paddingHorizontal:Spacing.screenPadding,paddingBottom:112},header:{paddingTop:10,paddingBottom:12,gap:10},showcaseBanner:{position:'relative',overflow:'hidden',borderRadius:BorderRadius.lg,borderWidth:1,borderColor:Colors.cardBorder,backgroundColor:Colors.card,paddingHorizontal:14,paddingVertical:14,minHeight:74,justifyContent:'center'},showcaseImage:{...StyleSheet.absoluteFill,width:'100%',height:'100%',opacity:0.9},showcaseScrim:{...StyleSheet.absoluteFill,backgroundColor:'rgba(0, 0, 0, 0.56)'},showcaseScrimWeb:{backgroundImage:'linear-gradient(90deg, rgba(0, 0, 0, 0.94) 0%, rgba(0, 0, 0, 0.72) 55%, rgba(0, 0, 0, 0.25) 100%)'} as any,titleRow:{minHeight:37,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},titleCopy:{gap:2},showcaseEyebrow:{color:Colors.primary,fontSize:10,fontWeight:'700',letterSpacing:1.2},pageTitle:{color:Colors.textPrimary,fontSize:22,fontWeight:Typography.bold},headerActions:{flexDirection:'row',alignItems:'center',gap:8},icon:{width:36,height:36,alignItems:'center',justifyContent:'center',borderRadius:BorderRadius.md,backgroundColor:'rgba(0, 0, 0, 0.85)',borderWidth:1,borderColor:Colors.borderLight},add:{width:36,height:36,alignItems:'center',justifyContent:'center',borderRadius:BorderRadius.md,backgroundColor:Colors.primary},tabs:{flexDirection:'row',padding:3,borderRadius:11,backgroundColor:Colors.surface},tab:{flex:1,minHeight:34,alignItems:'center',justifyContent:'center',borderRadius:9},tabSelected:{backgroundColor:Colors.surfaceHighlight},tabText:{color:Colors.textMuted,fontSize:12,fontWeight:Typography.medium},tabTextSelected:{color:Colors.textPrimary,fontWeight:Typography.semiBold},listHeader:{minHeight:29,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},resultCount:{color:Colors.textMuted,fontSize:11},sort:{minHeight:30,flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:7},sortText:{color:Colors.textSecondary,fontSize:11,fontWeight:Typography.medium},sortScrim:{flex:1,justifyContent:'center',alignItems:'center',padding:24,backgroundColor:Colors.overlay},sortMenu:{width:'100%',maxWidth:340,padding:14,gap:7,borderRadius:14,backgroundColor:Colors.surface,borderWidth:1,borderColor:Colors.border},sortTitle:{paddingHorizontal:8,paddingBottom:5,color:Colors.textPrimary,fontSize:14,fontWeight:Typography.semiBold},sortOption:{minHeight:42,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:9,borderRadius:9},error:{color:Colors.warning,fontSize:11},loadMore:{height:45,alignItems:'center',justifyContent:'center'},loadMoreText:{color:Colors.primary,fontSize:12,fontWeight:Typography.semiBold},empty:{alignItems:'center',gap:9,padding:24},emptyText:{textAlign:'center',color:Colors.textMuted,fontSize:12,lineHeight:18},skeletons:{gap:10},skeleton:{minHeight:105,flexDirection:'row',gap:12,padding:15,borderWidth:1,borderColor:Colors.border,borderRadius:BorderRadius.lg,backgroundColor:Colors.card},skeletonIcon:{width:43,height:43,borderRadius:12,backgroundColor:Colors.surfaceHighlight},skeletonLines:{flex:1,gap:9,paddingTop:3},skeletonTitle:{width:'48%',height:11,borderRadius:6,backgroundColor:Colors.surfaceHighlight},skeletonBody:{width:'90%',height:8,borderRadius:5,backgroundColor:Colors.surfaceHighlight},skeletonBodyShort:{width:'66%',height:8,borderRadius:5,backgroundColor:Colors.surfaceHighlight},discount:{padding:15,gap:8,borderWidth:1,borderColor:Colors.cardBorder,borderRadius:BorderRadius.lg,backgroundColor:Colors.card},discountTool:{color:Colors.textMuted,fontSize:11,fontWeight:Typography.semiBold,letterSpacing:0.4,textTransform:'uppercase'},discountTitle:{color:Colors.textPrimary,fontSize:14,fontWeight:Typography.semiBold},discountBody:{color:Colors.textSecondary,fontSize:12,lineHeight:18},discountExpiry:{color:Colors.textMuted,fontSize:10},offerLink:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:5,paddingTop:2},offerLinkText:{color:Colors.textPrimary,fontSize:11,fontWeight:Typography.semiBold}});
