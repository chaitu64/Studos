import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, Typography, BorderRadius } from '../../../constants/theme';
import type { AiTool } from '../models';
import { AiToolLogo } from './AiToolLogo';
import { SpringPop } from '../../../components/motion/MotionPrimitives';

function AiToolCardView({ tool, onBookmark, bookmarkPending = false }: { tool: AiTool; onBookmark: (toolId: string) => void; bookmarkPending?: boolean }) {
  const open = () => router.push({ pathname: '/toolkit/[id]', params: { id: tool.id } } as never);
  return <View style={styles.card}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${tool.name}`} onPress={open} style={(state) => [styles.openArea, state.pressed && styles.pressed, (state as { hovered?: boolean }).hovered && styles.hovered]}>
      <View style={styles.top}><AiToolLogo key={tool.website_url} name={tool.name} website={tool.website_url}/><View style={styles.copy}><Text numberOfLines={1} style={styles.name}>{tool.name}</Text>{tool.use_cases?.trim() ? <Text numberOfLines={1} style={styles.use}>{tool.use_cases.trim()}</Text> : null}<Text numberOfLines={3} style={styles.description}>{tool.description}</Text></View></View>
      <View style={styles.stats}><View style={styles.stat}><Ionicons name="heart" size={14} color={Colors.primary}/><Text style={styles.statText}>{tool.helpful_count} helpful</Text></View><View style={styles.stat}><Ionicons name="star" size={13} color={Colors.textSecondary}/><Text style={styles.statText}>{tool.review_count} {tool.review_count === 1 ? 'review' : 'reviews'}</Text></View><Ionicons name="chevron-forward" size={16} color={Colors.textMuted}/></View>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={tool.bookmarked ? `Remove ${tool.name} from saved tools` : `Save ${tool.name}`} accessibilityState={{ selected: tool.bookmarked, disabled: bookmarkPending }} disabled={bookmarkPending} onPress={() => onBookmark(tool.id)} style={styles.bookmark}><SpringPop active={Boolean(tool.bookmarked)}><Ionicons name={tool.bookmarked ? 'bookmark' : 'bookmark-outline'} size={19} color={tool.bookmarked ? Colors.primary : Colors.textMuted}/></SpringPop></Pressable>
  </View>;
}
export const AiToolCard = memo(AiToolCardView);

const styles=StyleSheet.create({card:{position:'relative',borderWidth:1,borderColor:Colors.cardBorder,borderRadius:BorderRadius.lg,backgroundColor:Colors.card,overflow:'hidden'},openArea:{padding:15,paddingRight:48,gap:12},hovered:{backgroundColor:Colors.surfaceElevated},top:{flexDirection:'row',alignItems:'flex-start',gap:12},copy:{flex:1,minWidth:0,gap:4},name:{color:Colors.textPrimary,fontSize:15,lineHeight:19,fontWeight:Typography.semiBold},use:{color:Colors.textMuted,fontSize:11,lineHeight:15,fontWeight:Typography.medium},description:{color:Colors.textSecondary,fontSize:12,lineHeight:17},stats:{flexDirection:'row',alignItems:'center',gap:15},stat:{flexDirection:'row',alignItems:'center',gap:5},statText:{color:Colors.textMuted,fontSize:11},bookmark:{position:'absolute',right:9,top:10,width:34,height:34,alignItems:'center',justifyContent:'center'},pressed:{opacity:.82}});
