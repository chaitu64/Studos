import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Colors, Spacing, Typography } from '../../../constants/theme';
import { ToolCardSkeleton } from '../../../components/ui/Skeleton';
import { aiToolRepository } from '../../../services/v2/toolkit/aiToolRepository';
import { AiToolCard } from '../components/AiToolCard';
import type { AiTool } from '../models';

export default function SavedToolkitScreen(){
 const[tools,setTools]=useState<AiTool[]>([]),[loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[error,setError]=useState('');
 const pending=useRef(new Set<string>());
 const load=useCallback((pull=false)=>{if(pull)setRefreshing(true);else setLoading(true);setError('');void aiToolRepository.saved().then(setTools).catch((cause)=>setError(cause instanceof Error?cause.message:'Saved tools could not be loaded.')).finally(()=>{setLoading(false);setRefreshing(false);});},[]);
 useFocusEffect(useCallback(()=>{load();},[load]));
 const toggle=async(id:string)=>{if(pending.current.has(id))return;const current=tools.find((item)=>item.id===id);if(!current)return;pending.current.add(id);setTools((items)=>items.filter((item)=>item.id!==id));try{await aiToolRepository.bookmark(id,false);}catch(cause){setTools((items)=>[current,...items]);setError(cause instanceof Error?cause.message:'Could not remove saved tool.');}finally{pending.current.delete(id);}};
 return <SafeAreaView style={styles.safe} edges={['top']}><FlatList<AiTool> data={tools} keyExtractor={(item)=>item.id} renderItem={({item})=><AiToolCard tool={item} bookmarkPending={pending.current.has(item.id)} onBookmark={toggle}/>} ItemSeparatorComponent={()=> <View style={{height:10}}/>} contentContainerStyle={styles.content} ListHeaderComponent={<View style={styles.header}><Pressable accessibilityRole="button" onPress={()=>router.back()}><Text style={styles.back}>‹  Toolkit</Text></Pressable><Text style={styles.title}>Saved tools</Text>{error?<Pressable onPress={()=>load()}><Text style={styles.error}>{error} · Retry</Text></Pressable>:null}</View>} ListEmptyComponent={loading?<ToolCardSkeleton count={3} />:<Text style={styles.empty}>No saved AI tools yet.</Text>} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>load(true)} tintColor={Colors.primary}/>} /></SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:Colors.background},content:{width:'100%',maxWidth:760,alignSelf:'center',padding:Spacing.screenPadding,paddingBottom:32},header:{gap:14,paddingBottom:15},back:{color:Colors.primary,fontSize:13,fontWeight:Typography.semiBold},title:{color:Colors.textPrimary,fontSize:21,fontWeight:Typography.bold},error:{color:Colors.warning,fontSize:12},empty:{padding:24,textAlign:'center',color:Colors.textMuted,fontSize:12}});
